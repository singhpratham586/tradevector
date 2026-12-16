#include "../order-book/book.hpp"

#ifdef _WIN32
#define TV_EXPORT __declspec(dllexport)
#else
#define TV_EXPORT __attribute__((visibility("default")))
#endif

// Input and output buffers are arrays of (price, shares). One report per level.
extern "C" TV_EXPORT int sweep(const tv::Value *levels, int n, int buy,
    tv::Value qty, tv::Value limit, int fok, tv::Value *out) noexcept {
  using namespace tv;
  if (!levels || !out || n < 1 || n > 128 || limit <= 0) return -1;
  try {
    Book book;
    for (int i = 0; i < n; ++i) {
      auto r = book.submit({i+1, levels[i*2],levels[i*2+1],buy ? Side::sell : Side::buy});
      if (r.status != Status::resting) return -1;
    }
    auto result = book.submit({n+1,limit,qty,buy ? Side::buy : Side::sell,
                               fok ? Policy::fok : Policy::ioc});
    if (result.status == Status::rejected) return -1;
    int count = 0;
    for (const auto &t : result.trades) {
      out[count++] = t.price;
      out[count++] = t.qty;
    }
    return count/2;
  } catch (...) { return -1; }
}
