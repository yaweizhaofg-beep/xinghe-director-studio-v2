#!/bin/bash
cd "$(dirname "$0")" || exit 1
/usr/bin/python3 -B server/mac_services.py start || exit 1
if [ "$1" != --no-open ]; then open http://127.0.0.1:8764/; fi
