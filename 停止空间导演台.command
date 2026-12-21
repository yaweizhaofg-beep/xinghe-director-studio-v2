#!/bin/bash
cd "$(dirname "$0")" || exit 1
/usr/bin/python3 -B server/mac_services.py stop && echo '已停止本账户的导演台服务并关闭登录自启。'
