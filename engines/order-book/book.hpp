#pragma once
#include "types.hpp"
#include <algorithm>
#include <list>
#include <map>
#include <unordered_map>
#include <stdexcept>

namespace tv {
class Book {
  using Queue = std::list<Order>;
  using Bids = std::map<Value, Queue, std::greater<Value>>;
  using Asks = std::map<Value, Queue>;
  Bids bids;
  Asks asks;
  std::unordered_map<Value, Queue::iterator> index;
  Rules rules;
  Value sequence = 0;

  template<class Levels>
  static std::vector<Level> snapshot(const Levels &levels, std::size_t count) {
    std::vector<Level> out;
    for (const auto &[price, queue] : levels) {
      if (out.size() == count) break;
      Value qty = 0;
      for (const auto &o : queue) qty += o.qty;
      out.push_back({price,qty});
    }
    return out;
  }
  bool valid(const Order &o) const {
    return o.id > 0 && o.qty > 0 && o.qty <= rules.max_qty &&
      (o.policy == Policy::market ? o.price == 0 :
       (o.price > 0 && o.price <= rules.max_price && o.price % rules.tick == 0));
  }
  template<class Levels> Report cross(Order, Levels &);
public:
  explicit Book(Rules r = {}) : rules(r) {
    if (r.tick <= 0 || r.max_qty <= 0 || r.max_qty > 100000000 ||
        r.max_price <= 0 || r.capacity > 10000000)
      throw std::invalid_argument("exchange limits");
  }
  Book(const Book&) = delete;
  Book& operator=(const Book&) = delete;
  auto depth(Side s, std::size_t n = 10) const {
    return s == Side::buy ? snapshot(bids,n) : snapshot(asks,n);
  }
  Value spread() const {
    return asks.empty() || bids.empty() ? 0 : asks.begin()->first - bids.begin()->first;
  }
  Report submit(Order);
  bool cancel(Value);
  Report amend(Value, Value, Value);
};
}

namespace tv {
template<class Levels>
Report Book::cross(Order o, Levels &opposite) {
  auto crosses = [&](Value p) {
    return o.policy == Policy::market || (o.side == Side::buy ? p <= o.price : p >= o.price);
  };
  if (o.policy == Policy::fok) {
    Value need = o.qty;
    for (const auto &[price,queue] : opposite) {
      if (!crosses(price) || need <= 0) break;
      for (auto &maker : queue) need -= maker.qty;
    }
    if (need > 0) return {Status::cancelled,o.qty,{}};
  }
  Report out;
  while (o.qty && !opposite.empty() && crosses(opposite.begin()->first)) {
    auto level = opposite.begin();
    Queue &queue = level->second;
    Order &maker = queue.front();
    Value qty = std::min(o.qty, maker.qty);
    out.trades.push_back({++sequence,maker.id,o.id,maker.price,qty});
    o.qty -= qty;
    maker.qty -= qty;
    if (!maker.qty) {
      index.erase(maker.id);
      queue.pop_front();
      if (queue.empty()) opposite.erase(level);
    }
  }
  out.remaining = o.qty;
  if (!o.qty) out.status = Status::filled;
  else if (o.policy == Policy::gtc) {
    auto &queue = o.side == Side::buy ? bids[o.price] : asks[o.price];
    queue.push_back(o);
    index.emplace(o.id,std::prev(queue.end()));
    out.status = out.trades.empty() ? Status::resting : Status::partial;
  } else out.status = Status::cancelled;
  return out;
}

inline Report Book::submit(Order o) {
  if (!valid(o) || index.count(o.id) || index.size() >= rules.capacity) return {};
  return o.side == Side::buy ? cross(o,asks) : cross(o,bids);
}
}

namespace tv {
inline bool Book::cancel(Value id) {
  auto found = index.find(id);
  if (found == index.end()) return false;
  auto pos = found->second;
  auto remove = [&](auto &levels) {
    auto level = levels.find(pos->price);
    level->second.erase(pos);
    if (level->second.empty()) levels.erase(level);
  };
  if (pos->side == Side::buy) remove(bids); else remove(asks);
  index.erase(found);
  return true;
}
inline Report Book::amend(Value id, Value price, Value qty) {
  auto found = index.find(id);
  if (found == index.end()) return {};
  Order &old = *found->second;
  Order updated{id,price,qty,old.side};
  if (!valid(updated)) return {};
  if (old.price == price && qty <= old.qty) {
    old.qty = qty;
    return {Status::resting,qty,{}};
  }
  cancel(id);
  return submit(updated);
}
}
