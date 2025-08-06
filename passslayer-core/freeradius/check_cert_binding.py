import sys
import json
from pathlib import Path

DB_FILE = Path("/etc/freeradius/data/cert_bindings.json")
BANNED_FILE = Path("/etc/freeradius/data/banned_certs_macs.json")

# 初始化绑定数据库文件
if not DB_FILE.exists():
    DB_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(DB_FILE, "w") as f:
        json.dump({}, f)

# 初始化禁用列表文件
if not BANNED_FILE.exists():
    BANNED_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(BANNED_FILE, "w") as f:
        json.dump({"banned_serials": [], "banned_macs": []}, f, indent=2)

# 加载绑定数据
with open(DB_FILE, "r") as f:
    bindings = json.load(f)

# 加载封禁数据
with open(BANNED_FILE, "r") as f:
    banned_data = json.load(f)
    banned_serials = set(banned_data.get("banned_serials", []))
    banned_macs = set(banned_data.get("banned_macs", []))

# 获取输入参数
serial = sys.argv[1].strip()
mac = sys.argv[2].strip()

# 黑名单检查
if serial in banned_serials or mac in banned_macs:
    print("Tmp-String-0 := FAIL")
    sys.exit(0)

# 检查MAC是否已被其他序列号绑定
for existing_serial, bound_mac in bindings.items():
    if bound_mac == mac and existing_serial != serial:
        print("Tmp-String-0 := FAIL")
        sys.exit(0)

# 序列号已绑定，但MAC不一致
if serial in bindings:
    expected_mac = bindings[serial]
    if expected_mac and mac != expected_mac:
        print("Tmp-String-0 := FAIL")
        sys.exit(0)
else:
    # 新绑定
    bindings[serial] = mac
    with open(DB_FILE, "w") as f:
        json.dump(bindings, f, indent=2)

print("Tmp-String-0 := OK")
sys.exit(0) 