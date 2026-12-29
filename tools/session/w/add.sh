# usage: bash add.sh <contentN> <rethinkN> <oldBuild> <newBuild> "msg"
printf 'from hdr import *\nR={}\n' > rethink$2.py; printf "from hdr import *\nGR='x'\n" > ev$2.py
bash go.sh $1 $2 $2 $3 $4 "$5" 2>&1 | tail -4
