#!/bin/sh
cd /home/albert/games/spiral-drop && K3S_CPU=2 K3S_MEM=6Gi ~/games/tools/k3s-game.sh spiral-drop --host hd-1 --cmd "STARHERMIT=\$STARHERMIT_RUNTIME; mkdir -p out/playtest/desktop; STARHERMIT_RENDER_CHECK_PNG=out/playtest/desktop \$STARHERMIT . --render-check --no-motion-blur --guest --script $1 2>&1 | grep -v '^image\|^upscaler'" --fetch out/playtest/desktop > $2 2>&1
