#include "../order-book/book.hpp"
#include <iostream>
#include <sstream>
#include <string>

int main() {
  using namespace tv;
  Book book;
  std::string line;
  while (std::getline(std::cin,line)) {
    std::istringstream input(line);
    std::string op, policy;
    Value id, price, qty;
    Report r;
    if (!(input >> op >> id)) return 2;
    if (op == "cancel") {
      if (book.cancel(id)) r.status = Status::cancelled;
    } else {
      if (!(input >> price >> qty)) return 2;
      if (op == "amend") r = book.amend(id,price,qty);
      else {
        if (!(input >> policy) || (op != "buy" && op != "sell")) return 2;
        Policy p;
        if (policy == "gtc") p = Policy::gtc;
        else if (policy == "ioc") p = Policy::ioc;
        else if (policy == "fok") p = Policy::fok;
        else if (policy == "market") p = Policy::market;
        else return 2;
        r = book.submit({id,price,qty,op == "buy" ? Side::buy : Side::sell,p});
      }
    }
    for (auto t : r.trades)
      std::cout << "trade " << t.seq << ' ' << t.maker << ' ' << t.taker << ' '
                << t.price << ' ' << t.qty << '\n';
    const char *names[]{"rejected","resting","partial","filled","cancelled"};
    std::cout << id << ' ' << names[int(r.status)] << ' ' << r.remaining << '\n';
  }
}
