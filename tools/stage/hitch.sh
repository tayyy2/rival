G=@TOOLS@/stage; cd $G
until mkdir ../gpu.lock 2>/dev/null; do sleep 1; done; trap "rmdir $G/../gpu.lock" EXIT
node hitch.cjs "$@"
