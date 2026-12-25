S=@TOOLS@
until mkdir $S/gpu.lock 2>/dev/null; do sleep 1; done; trap "rmdir $S/gpu.lock" EXIT
