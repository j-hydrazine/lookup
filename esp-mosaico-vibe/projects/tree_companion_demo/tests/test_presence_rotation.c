#include <assert.h>
#include "../components/app_presence/presence_rotation.h"

int main(void)
{
    const uint8_t src[] = {1,11,21, 2,12,22, 3,13,23, 4,14,24, 5,15,25, 6,16,26};
    const uint8_t expected[4][6] = {{1,2,3,4,5,6}, {3,6,2,5,1,4},
                                   {6,5,4,3,2,1}, {4,1,5,2,6,3}};
    uint8_t dst[18];
    for (unsigned turn = 0; turn < 4; ++turn) {
        presence_rotate_bgr(src, dst, 3, 2, turn);
        for (unsigned i = 0; i < 6; ++i) {
            for (unsigned c = 0; c < 3; ++c) {
                assert(dst[i * 3 + c] == expected[turn][i] + c * 10);
            }
        }
    }
}
