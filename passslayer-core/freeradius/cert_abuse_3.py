# R5	MAC地址频繁切换	同一证书认证过程中的 MAC 地址频繁变化

import json
import os
import sys

LAST_MAC_PATH   = '/etc/freeradius/data/cert_last_mac.json'
BANNED_PATH     = '/etc/freeradius/data/banned_certs_macs.json'
BINDINGS_PATH   = '/etc/freeradius/data/cert_bindings.json'

def load_json(path):
    if os.path.exists(path):
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    return {}

def save_json(path, data):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

def ban_certificate_and_mac(serial, mac_list):
    banned = load_json(BANNED_PATH)
    bindings = load_json(BINDINGS_PATH)

    if serial and serial not in banned.setdefault('banned_serials', []):
        banned['banned_serials'].append(serial)

    banned_macs = banned.setdefault('banned_macs', [])
    for mac in mac_list:
        to_del = [s for s, m in bindings.items() if m == mac]
        if mac not in banned_macs:
            banned_macs.append(mac)

    if serial in bindings:
        del bindings[serial]
        
    for s in to_del:
        del bindings[s]

    save_json(BANNED_PATH, banned)
    save_json(BINDINGS_PATH, bindings)

def main():
    serial = sys.argv[1]
    mac = sys.argv[2].lower()

    data = load_json(LAST_MAC_PATH)

    mac_list = data.get("MAC", [])

    if mac and mac not in mac_list:
        mac_list.append(mac)

    if serial:
        data["serial"] = serial

    data["MAC"] = mac_list

    if len(set(mac_list)) == 1:
        save_json(LAST_MAC_PATH, data)
        print("Tmp-String-0 := OK")
        sys.exit(0)
    else:
        ban_certificate_and_mac(serial, mac_list)
        print("Tmp-String-0 := FAIL")
        sys.exit(0)

if __name__ == '__main__':
    main() 