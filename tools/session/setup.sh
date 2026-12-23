# يُشغَّل مرة في أول كل محادثة جديدة: bash tools/session/setup.sh   (المستودع في /home/claude/hieroglyph)
set -e
[ "$(pwd)" = /home/claude/hieroglyph ] || { echo "انسخ المستودع إلى /home/claude/hieroglyph أولًا"; exit 1; }
mkdir -p /home/claude/w; cp tools/session/w/* /home/claude/w/; cp tools/session/home/* /home/claude/; cp tools/session/tmp/* /tmp/
echo "جاهز. اقرأ tools/session/CONTINUE.md"
