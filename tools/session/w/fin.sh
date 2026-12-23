# fin.sh content rethink build oldver newver uids...
set -e
cd /home/claude/w; python3 build_gen.py $1 $2 $3
cd /home/claude/hieroglyph; rm -rf ../w/bak; cp -r analysis ../w/bak
python3 -W ignore ../w/build$3.py || { rm -rf analysis; cp -r ../w/bak analysis; echo RESTORED; exit 1; }
python3 tools/propagate.py > /tmp/pp; grep "^===" /tmp/pp | grep -v "جديدة 0، أدلة" || true
for u in $(grep -o "^=== r[0-9]*" /tmp/pp | cut -c5-); do python3 tools/propagate.py --mark $u >/dev/null 2>&1 || echo bad $u; done
python3 tools/priority.py >/tmp/pri || true; sed -n 1,8p /tmp/pri; python3 tools/deep.py | tail -1; sed -i "s/$4/$5/" index.html; grep -c $5 index.html; python3 tools/datav.py | tail -1; rm -rf tools/__pycache__
