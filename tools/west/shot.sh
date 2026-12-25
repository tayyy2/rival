# shot.sh key class [slot]: six standard views, background-safe
V="0.4/3.3/1/idle:0;-0.4/3.3/1/guard:0;2.7/3.5/1.05/idle:0;0.35/0.95/1.68/idle:0;0.6/3.8/1/heavy1:0.5"; bash $(dirname $0)/prev.sh "$1=c=$2&t=1&slot=${3:-0}&v=$V&w=390&h=600${4}"
