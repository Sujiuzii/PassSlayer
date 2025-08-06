# R1	多终端滥用	        同一证书在多个 MAC 地址上被使用，超过合理阈值（认证失败中的设备 >= 2 台）
# R2	认证失败过多	    某证书在一定时间内认证失败次数超过阈值（ 10 分钟内失败超过 10 次）
# R3	同 MAC 用多个证书	同一个 MAC 地址尝试多个证书认证（认证失败的证书超过 2 个）
#
# -------------------------------------------------------------------------------------------
# R1	R2
# {
# 	证书序列号：{
# 		MAC1：[时间戳1、时间戳2 ...]，
# 		MAC2：[时间戳1、时间戳2 ...]
# 	}
# }
# -------------------------------------------------------------------------------------------
# R3
# {
# 	MAC：[序列号1，序列号2]
# }
# -------------------------------------------------------------------------------------------

import json
import os
import sys
import time
from datetime import datetime

A_THRESHOLD = 10     # R2 阈值：单位时间内失败次数
B_THRESHOLD = 2      # R1 阈值：同一证书失败的 MAC 数 >= 2
C_THRESHOLD = 2     # R3 阈值：同一 MAC 使用失败证书数 >= 2
TIME_WINDOW = 600    # R2 检测时间窗（秒）

FAILURES_PATH   = '/etc/freeradius/data/failures.json'                   # R1 & R2 共用
MAC_FAILURES_PATH = '/etc/freeradius/data/mac_failures.json'             # R3
BINDINGS_PATH   = '/etc/freeradius/data/cert_bindings.json'              # 绑定记录
BANNED_PATH     = '/etc/freeradius/data/banned_certs_macs.json'          # 禁用列表

def load_json(path):
    if os.path.exists(path):
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    return {}

def save_json(path, data):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

def count_recent_failures(failures, serial, time):
    """从 failures[serial] 的所有 MAC 列表里，合并并过滤 TIME_WINDOW 内的时间戳，返回总数。"""
    if serial not in failures:
        return 0
    cnt = 0
    for mac, ts_list in failures[serial].items():
        # 只统计最近 TIME_WINDOW 秒内的
        for ts in ts_list:
            if time - ts <= TIME_WINDOW:
                cnt += 1
    return cnt

def ban_and_cleanup(banned, bindings, serial=None, mac=None):
    """向 banned.json 加入，并从 bindings 中删除对应记录。"""
    changed = False
    if serial:
        if serial not in banned.setdefault("banned_serials", []):
            banned["banned_serials"].append(serial)
            changed = True
            print(f"[BANNED] 证书 {serial}")
        # 删除绑定
        if serial in bindings:
            del bindings[serial]
    if mac:
        if mac not in banned.setdefault("banned_macs", []):
            banned["banned_macs"].append(mac)
            changed = True
            print(f"[BANNED] 设备 {mac}")
        # 删除绑定中所有该 MAC 的条目
        to_del = [s for s, m in bindings.items() if m == mac]
        for s in to_del:
            del bindings[s]
    return changed

def main():
    if len(sys.argv) != 3:
        sys.exit(1)

    serial = sys.argv[1]
    mac    = sys.argv[2].lower()
    now = int(time.time())
    # time   = sys.argv[3]

    # 加载所有数据
    failures    = load_json(FAILURES_PATH)
    mac_failures= load_json(MAC_FAILURES_PATH)
    bindings    = load_json(BINDINGS_PATH)
    banned      = load_json(BANNED_PATH)
    
    # try:
    #     time = datetime.strptime(ts_str, "%Y-%m-%d %H:%M:%S.%f")
    # except ValueError:
    #     time = datetime.strptime(ts_str, "%Y-%m-%d %H:%M:%S")
    # time = int(time.timestamp())

    # 如果已禁用，直接退出
    if serial in banned.get("banned_serials", []) or mac in banned.get("banned_macs", []):
        sys.exit(0)

    # 记录失败
    failures.setdefault(serial, {})
    failures[serial].setdefault(mac, [])
    failures[serial][mac].append(now)
    save_json(FAILURES_PATH, failures)

    mac_serials = mac_failures.setdefault(mac, [])
    if serial not in mac_serials:
        mac_serials.append(serial)
        save_json(MAC_FAILURES_PATH, mac_failures)

    # 滥用检测
    # R1: 同一证书在多个 MAC 地址上被使用，超过合理阈值（认证失败中的设备 >= 2 台）
    if len(failures.get(serial, {})) >= B_THRESHOLD:
        if ban_and_cleanup(banned, bindings, serial=serial):
            save_json(BANNED_PATH, banned)
            save_json(BINDINGS_PATH, bindings)
        return

    # R2: 某证书在一定时间内认证失败次数超过阈值（ 10 分钟内失败超过 10 次）
    recent_failures = count_recent_failures(failures, serial, now)
    if recent_failures >= A_THRESHOLD:
        if ban_and_cleanup(banned, bindings, serial=serial):
            save_json(BANNED_PATH, banned)
            save_json(BINDINGS_PATH, bindings)
        return

    # R3: 同一个 MAC 地址尝试多个证书认证（认证失败的证书超过 2 个）
    if len(mac_failures.get(mac, [])) >= C_THRESHOLD:
        if ban_and_cleanup(banned, bindings, mac=mac):
            save_json(BANNED_PATH, banned)
            save_json(BINDINGS_PATH, bindings)
        return

    # 没有命中任何滥用条件
    sys.exit(0)

if __name__ == '__main__':
    main() 