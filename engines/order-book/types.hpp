#pragma once
#include <cstdint>
#include <vector>

namespace tv {
using Value = std::int64_t;
enum class Side { buy, sell };
enum class Policy { gtc, ioc, fok, market };
enum class Status { rejected, resting, partial, filled, cancelled };
struct Order {
  Value id, price, qty;
  Side side;
  Policy policy = Policy::gtc;
};
struct Trade {
  Value seq, maker, taker, price, qty;
};
struct Report {
  Status status = Status::rejected;
  Value remaining = 0;
  std::vector<Trade> trades;
};
struct Level { Value price, qty; };
struct Rules {
  Value tick = 1, max_qty = 1000000, max_price = 100000000;
  std::size_t capacity = 100000;
};
}
