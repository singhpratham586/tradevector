#include "../engines/order-book/book.hpp"
#include <algorithm>
#include <chrono>
#include <iostream>
#include <vector>
int main() {
  using clock = std::chrono::steady_clock;
  using namespace tv;
  constexpr int count = 409600;
  for (int burst : {1, 256}) {
    Book book;
    std::vector<long long> latency;
    latency.reserve(count);
    int trades = 0;
    const auto start = clock::now();
    for (int i=0; i<count; ++i) {
      auto before = clock::now();
      bool passive = (i/burst)%2==0;
      auto r = book.submit({i+1,10000,25,passive ? Side::sell : Side::buy});
      auto after = clock::now();
      trades += static_cast<int>(r.trades.size());
      latency.push_back(std::chrono::duration_cast<std::chrono::nanoseconds>(after-before).count());
    }
    double seconds = std::chrono::duration<double>(clock::now()-start).count();
    std::sort(latency.begin(),latency.end());
    std::cout << "burst=" << burst << " submitted=" << count << " fills=" << trades
              << " orders/s=" << static_cast<long long>(count/seconds)
              << " trades/s=" << static_cast<long long>(trades/seconds)
              << " p50_ns=" << latency[count/2] << " p95_ns=" << latency[95*count/100]
              << " p99_ns=" << latency[99*count/100] << " max_ns=" << latency.back() << '\n';
  }
}
