cd /home/claude/hieroglyph; for u in "$@"; do python3 -W ignore /tmp/b2.py $u > /tmp/d_$u 2>&1; echo; head -c 4300 /tmp/d_$u | cut -c1-380; done; rm -rf tools/__pycache__
