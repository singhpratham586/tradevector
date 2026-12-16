#include "../engines/order-book/book.hpp"
#include <random>
#include <stdexcept>
#define CHECK(x) if (!(x)) throw std::logic_error(#x)
int main() {
  using namespace tv;
  Book b;
  auto bid = Side::buy, ask = Side::sell;
  b.submit({1,102,2,ask});
  b.submit({2,101,5,ask});
  b.submit({3,101,7,ask});
  CHECK(b.submit({1,99,1,bid}).status == Status::rejected);
  CHECK(b.amend(2,101,3).remaining == 3);
  CHECK(b.submit({4,101,11,bid,Policy::fok}).trades.empty());
  CHECK(b.depth(ask).front().qty == 10);
  auto r = b.submit({5,0,4,bid,Policy::market});
  CHECK(r.trades[0].maker == 2 && r.trades[1].maker == 3);
  CHECK(b.cancel(3) && !b.cancel(3));
  CHECK(b.submit({6,101,1,bid,Policy::ioc}).remaining == 1);
  CHECK(b.depth(bid).empty());
  b.submit({7,100,3,bid});
  CHECK(b.spread() == 2);
  CHECK(b.amend(7,103,4).status == Status::partial);
  CHECK(b.submit({8,102,0,bid}).status == Status::rejected);
  std::mt19937 gen(819);
  for (int i=9; i<30009; ++i) {
    Value qty = 1 + gen()%100;
    auto x = b.submit({i,90 + Value(gen()%20),qty,gen()%2 ? bid : ask});
    for (auto &t : x.trades) { CHECK(t.qty>0 && t.maker!=t.taker); qty -= t.qty; }
    CHECK(qty == x.remaining);
    CHECK(b.depth(bid,1).empty() || b.depth(ask,1).empty() || b.spread() > 0);
  }
}
