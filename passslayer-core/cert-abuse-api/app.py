#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
证书异常检测API服务
提供证书滥用情况查询、黑名单管理等接口
"""

from flask import Flask, request, jsonify
from flask_sqlalchemy import SQLAlchemy
from datetime import datetime, timedelta
import json
import os
import logging
from pathlib import Path

# 配置日志
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)

# 数据库配置
def build_database_url():
    """构建数据库连接URL，正确处理密码中的特殊字符"""
    db_host = os.environ.get('DB_HOST', 'localhost')
    db_port = os.environ.get('DB_PORT', '5432')
    db_name = os.environ.get('POSTGRES_DB', 'passslayer_db')
    db_user = os.environ.get('POSTGRES_USER', 'passslayer_user')
    db_password = os.environ.get('POSTGRES_PASSWORD', '')
    
    # URL编码密码中的特殊字符
    import urllib.parse
    encoded_password = urllib.parse.quote_plus(db_password)
    
    return f"postgresql://{db_user}:{encoded_password}@{db_host}:{db_port}/{db_name}"

app.config['SQLALCHEMY_DATABASE_URI'] = os.environ.get('DATABASE_URL', build_database_url())
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db = SQLAlchemy(app)

# FreeRADIUS数据文件路径配置
FREERADIUS_DATA_PATH = os.environ.get('FREERADIUS_DATA_PATH', '/etc/freeradius/data')

# 数据模型
class CertEvent(db.Model):
    """证书事件记录"""
    id = db.Column(db.Integer, primary_key=True)
    cert_serial = db.Column(db.String(100), nullable=False, index=True)
    mac_address = db.Column(db.String(17), nullable=False, index=True)
    ap_id = db.Column(db.String(50))
    event_type = db.Column(db.String(20), nullable=False)  # auth_success, auth_fail, binding, abuse
    event_data = db.Column(db.Text)  # JSON格式的事件数据
    timestamp = db.Column(db.DateTime, default=datetime.utcnow, index=True)

class BannedItem(db.Model):
    """封禁项目"""
    id = db.Column(db.Integer, primary_key=True)
    item_type = db.Column(db.String(10), nullable=False)  # cert, mac
    item_value = db.Column(db.String(100), nullable=False, unique=True, index=True)
    reason = db.Column(db.String(200))
    banned_at = db.Column(db.DateTime, default=datetime.utcnow)
    banned_by = db.Column(db.String(50), default='system')

def load_freeradius_data(filename):
    """从FreeRADIUS数据文件加载数据"""
    filepath = Path(FREERADIUS_DATA_PATH) / filename
    if filepath.exists():
        try:
            with open(filepath, 'r', encoding='utf-8') as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"读取文件 {filepath} 错误: {e}")
    return {}

def save_freeradius_data(filename, data):
    """保存数据到FreeRADIUS数据文件"""
    filepath = Path(FREERADIUS_DATA_PATH) / filename
    filepath.parent.mkdir(parents=True, exist_ok=True)
    try:
        with open(filepath, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        return True
    except Exception as e:
        logger.error(f"写入文件 {filepath} 错误: {e}")
        return False

@app.route('/health', methods=['GET'])
def health_check():
    """健康检查接口"""
    return jsonify({'status': 'healthy', 'timestamp': datetime.utcnow().isoformat()})

@app.route('/api/cert/bindings', methods=['GET'])
def get_cert_bindings():
    """获取证书绑定信息"""
    bindings = load_freeradius_data('cert_bindings.json')
    return jsonify({
        'success': True,
        'data': bindings,
        'count': len(bindings)
    })

@app.route('/api/cert/banned', methods=['GET'])
def get_banned_items():
    """获取封禁列表"""
    banned_data = load_freeradius_data('banned_certs_macs.json')
    return jsonify({
        'success': True,
        'data': banned_data
    })

@app.route('/api/cert/failures', methods=['GET'])
def get_cert_failures():
    """获取证书认证失败记录"""
    failures = load_freeradius_data('failures.json')
    mac_failures = load_freeradius_data('mac_failures.json')
    
    return jsonify({
        'success': True,
        'data': {
            'cert_failures': failures,
            'mac_failures': mac_failures
        }
    })

@app.route('/api/cert/abuse/stats', methods=['GET'])
def get_abuse_stats():
    """获取滥用统计信息"""
    failures = load_freeradius_data('failures.json')
    banned_data = load_freeradius_data('banned_certs_macs.json')
    ap_usage = load_freeradius_data('ap_cert.json')
    
    stats = {
        'total_certificates': len(failures),
        'banned_certificates': len(banned_data.get('banned_serials', [])),
        'banned_devices': len(banned_data.get('banned_macs', [])),
        'total_ap_sessions': sum(len(sessions) for sessions in ap_usage.values()),
        'abuse_rules_triggered': {
            'R1_multi_device': 0,
            'R2_frequent_failures': 0,
            'R3_multi_cert_mac': 0,
            'R4_location_anomaly': 0,
            'R5_mac_switching': 0
        }
    }
    
    # 统计滥用规则触发情况（简化版本）
    for cert_serial, mac_data in failures.items():
        if len(mac_data) >= 2:  # R1: 多设备使用
            stats['abuse_rules_triggered']['R1_multi_device'] += 1
    
    return jsonify({
        'success': True,
        'data': stats
    })

@app.route('/api/cert/check/<cert_serial>', methods=['GET'])
def check_certificate(cert_serial):
    """检查特定证书的状态"""
    banned_data = load_freeradius_data('banned_certs_macs.json')
    bindings = load_freeradius_data('cert_bindings.json')
    failures = load_freeradius_data('failures.json')
    ap_usage = load_freeradius_data('ap_cert.json')
    
    is_banned = cert_serial in banned_data.get('banned_serials', [])
    bound_mac = bindings.get(cert_serial)
    failure_history = failures.get(cert_serial, {})
    ap_history = ap_usage.get(cert_serial, {})
    
    # 计算风险评分
    risk_score = 0
    risk_factors = []
    
    if is_banned:
        risk_score = 100
        risk_factors.append('已被封禁')
    else:
        # 多设备使用风险
        if len(failure_history) >= 2:
            risk_score += 30
            risk_factors.append('多设备使用')
        
        # 频繁失败风险
        recent_failures = 0
        current_time = int(datetime.utcnow().timestamp())
        for mac_failures in failure_history.values():
            for timestamp in mac_failures:
                if current_time - timestamp <= 600:  # 10分钟内
                    recent_failures += 1
        
        if recent_failures >= 5:
            risk_score += 40
            risk_factors.append('频繁认证失败')
        
        # AP切换风险
        if len(ap_history) >= 3:
            risk_score += 20
            risk_factors.append('频繁AP切换')
    
    return jsonify({
        'success': True,
        'data': {
            'cert_serial': cert_serial,
            'is_banned': is_banned,
            'bound_mac': bound_mac,
            'risk_score': min(risk_score, 100),
            'risk_factors': risk_factors,
            'failure_history': failure_history,
            'ap_history': ap_history
        }
    })

@app.route('/api/admin/ban', methods=['POST'])
def ban_item():
    """手动封禁证书或MAC地址"""
    data = request.get_json()
    if not data:
        return jsonify({'success': False, 'error': '请求数据无效'}), 400
    
    item_type = data.get('type')  # 'cert' or 'mac'
    item_value = data.get('value')
    reason = data.get('reason', '手动封禁')
    
    if not item_type or not item_value:
        return jsonify({'success': False, 'error': '类型和值不能为空'}), 400
    
    if item_type not in ['cert', 'mac']:
        return jsonify({'success': False, 'error': '类型必须是cert或mac'}), 400
    
    # 更新FreeRADIUS数据文件
    banned_data = load_freeradius_data('banned_certs_macs.json')
    if not banned_data:
        banned_data = {'banned_serials': [], 'banned_macs': []}
    
    if item_type == 'cert':
        if item_value not in banned_data.get('banned_serials', []):
            banned_data.setdefault('banned_serials', []).append(item_value)
    else:  # mac
        if item_value not in banned_data.get('banned_macs', []):
            banned_data.setdefault('banned_macs', []).append(item_value)
    
    if save_freeradius_data('banned_certs_macs.json', banned_data):
        # 同时记录到数据库
        banned_item = BannedItem(
            item_type=item_type,
            item_value=item_value,
            reason=reason,
            banned_by=request.headers.get('X-User', 'api')
        )
        db.session.add(banned_item)
        try:
            db.session.commit()
        except Exception as e:
            logger.error(f"数据库记录封禁失败: {e}")
        
        return jsonify({'success': True, 'message': f'{item_type} {item_value} 已被封禁'})
    else:
        return jsonify({'success': False, 'error': '封禁操作失败'}), 500

@app.route('/api/admin/unban', methods=['POST'])
def unban_item():
    """解除封禁"""
    data = request.get_json()
    if not data:
        return jsonify({'success': False, 'error': '请求数据无效'}), 400
    
    item_type = data.get('type')
    item_value = data.get('value')
    
    if not item_type or not item_value:
        return jsonify({'success': False, 'error': '类型和值不能为空'}), 400
    
    banned_data = load_freeradius_data('banned_certs_macs.json')
    if not banned_data:
        return jsonify({'success': False, 'error': '封禁列表为空'}), 404
    
    if item_type == 'cert':
        banned_list = banned_data.get('banned_serials', [])
        if item_value in banned_list:
            banned_list.remove(item_value)
    else:  # mac
        banned_list = banned_data.get('banned_macs', [])
        if item_value in banned_list:
            banned_list.remove(item_value)
    
    if save_freeradius_data('banned_certs_macs.json', banned_data):
        return jsonify({'success': True, 'message': f'{item_type} {item_value} 解封成功'})
    else:
        return jsonify({'success': False, 'error': '解封操作失败'}), 500

@app.route('/api/config/thresholds', methods=['GET', 'POST'])
def manage_thresholds():
    """管理滥用检测阈值配置"""
    config_file = Path(FREERADIUS_DATA_PATH) / 'abuse_config.json'
    
    if request.method == 'GET':
        # 默认配置
        default_config = {
            'A_THRESHOLD': 10,      # R2: 单位时间内失败次数
            'B_THRESHOLD': 2,       # R1: 同一证书失败的MAC数
            'C_THRESHOLD': 2,       # R3: 同一MAC使用失败证书数
            'TIME_WINDOW': 600,     # R2: 检测时间窗（秒）
            'SPEED_THRESHOLD': 0.1  # R4: 异地登录速度阈值 (km/s)
        }
        
        if config_file.exists():
            try:
                with open(config_file, 'r') as f:
                    config = json.load(f)
                    default_config.update(config)
            except Exception as e:
                logger.error(f"读取配置文件错误: {e}")
        
        return jsonify({'success': True, 'data': default_config})
    
    else:  # POST
        data = request.get_json()
        if not data:
            return jsonify({'success': False, 'error': '配置数据无效'}), 400
        
        try:
            config_file.parent.mkdir(parents=True, exist_ok=True)
            with open(config_file, 'w') as f:
                json.dump(data, f, indent=2)
            return jsonify({'success': True, 'message': '配置更新成功'})
        except Exception as e:
            logger.error(f"保存配置文件错误: {e}")
            return jsonify({'success': False, 'error': '配置保存失败'}), 500

@app.errorhandler(404)
def not_found(error):
    return jsonify({'success': False, 'error': '接口不存在'}), 404

@app.errorhandler(500)
def internal_error(error):
    return jsonify({'success': False, 'error': '内部服务器错误'}), 500

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
    
    app.run(host='0.0.0.0', port=int(os.environ.get('PORT', 5001)), debug=False) 