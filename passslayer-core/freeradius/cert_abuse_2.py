# R4	异地登录	同一证书在极短时间内出现在地理位置极远的 AP
# 
# -------------------------------------------------------------------------------------------
# {
# 	证书序列号：{
# 		AP_ID_1 : 时间戳 1
# 		AP_ID_2 : 时间戳 2
# 	}
# }
# -------------------------------------------------------------------------------------------

import json
import os
import sys
import time
import math

SPEED_THRESHOLD = 0.1     # 速度阈值 (km/s)，即 == 3600 km/h

AP_USAGE_PATH   = '/etc/freeradius/data/ap_cert.json'
BANNED_PATH     = '/etc/freeradius/data/banned_certs_macs.json'
BINDINGS_PATH   = '/etc/freeradius/data/cert_bindings.json'

# 经纬度
AP_LOCATIONS = {
    'b06ebf561d0c':   (39.9042, 200.4074),
    'b06ebf561d0d':   (2.1291, 13.2644),
    'b06ebf561d0e':   (88.2304, 100.4737),
}

def load_json(path):
    if os.path.exists(path):
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    return {}

def save_json(path, data):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

# Haversine 计算两点球面距离（公里）
def haversine(coord1, coord2):
    lat1, lon1 = coord1
    lat2, lon2 = coord2
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lon2 - lon1)
    a = math.sin(dphi/2)**2 + math.cos(phi1)*math.cos(phi2)*math.sin(dlmb/2)**2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))
    return 6371 * c

# 封禁并清理绑定记录
def ban_certificate(serial):
    banned = load_json(BANNED_PATH)
    bindings = load_json(BINDINGS_PATH)
    if serial not in banned.setdefault('banned_serials', []):
        banned['banned_serials'].append(serial)
    if serial in bindings:
        del bindings[serial]
    save_json(BANNED_PATH, banned)
    save_json(BINDINGS_PATH, bindings)

def main():
    if len(sys.argv) != 3:
        sys.exit(1)

    serial     = sys.argv[1]
    current_ap = sys.argv[2]
    now        = int(time.time())

    banned = load_json(BANNED_PATH)
    if serial in banned.get('banned_serials', []):
        sys.exit(0)

    # 加载历史 AP 使用记录：结构 { serial: { AP_ID: timestamp_str, ... } }
    ap_usage = load_json(AP_USAGE_PATH)
    serial_events = ap_usage.setdefault(serial, {})

    # 与已有不同 AP 比速率
    for prev_ap, ts_str in list(serial_events.items()):
        if prev_ap == current_ap:
            continue
        try:
            prev_ts = int(ts_str)
        except ValueError:
            continue
        dt = now - prev_ts
        if dt <= 0:
            continue
        if prev_ap in AP_LOCATIONS and current_ap in AP_LOCATIONS:
            dist  = haversine(AP_LOCATIONS[prev_ap], AP_LOCATIONS[current_ap])
            speed = dist / dt  # km/s
            if speed >= SPEED_THRESHOLD:
                ban_certificate(serial)
                print("Tmp-String-0 := FAIL")
                sys.exit(0)
                return

    # 无异常：更新或添加当前 AP 记录
    serial_events[current_ap] = str(now)
    save_json(AP_USAGE_PATH, ap_usage)
    print("Tmp-String-0 := OK")
    sys.exit(0)

if __name__ == '__main__':
    main() 