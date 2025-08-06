#!/usr/bin/env python3
"""
PassSlayer SSH 短期证书签发服务
提供 SSH 证书签发和管理功能
"""

import os
import json
import uuid
import tempfile
import subprocess
from datetime import datetime, timedelta
from flask import Flask, request, jsonify
from flask_cors import CORS
import psycopg2
from psycopg2.extras import RealDictCursor

app = Flask(__name__)
CORS(app)

# 配置
DB_HOST = os.getenv('DB_HOST', 'db')
DB_PORT = os.getenv('DB_PORT', '5432')
DB_NAME = os.getenv('POSTGRES_DB')
DB_USER = os.getenv('POSTGRES_USER')
DB_PASSWORD = os.getenv('POSTGRES_PASSWORD')
CA_KEY_PATH = '/app/ca_keys/ssh_ca'
CERT_VALIDITY_MINUTES = int(os.getenv('CERT_VALIDITY_MINUTES', '5'))

# 数据库连接
def get_db_connection():
    """获取数据库连接"""
    conn_string = f"dbname='{DB_NAME}' user='{DB_USER}' host='{DB_HOST}' port='{DB_PORT}' password='{DB_PASSWORD}'"
    return psycopg2.connect(conn_string)

# 用户管理
def get_user_by_id(user_id):
    """根据用户ID获取用户信息"""
    conn = get_db_connection()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                "SELECT id, username, roles, status FROM users WHERE id = %s",
                (user_id,)
            )
            return cur.fetchone()
    finally:
        conn.close()

def save_ssh_certificate(user_id, cert_serial, public_key_fingerprint, expires_at, cert_content):
    """保存 SSH 证书记录"""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """INSERT INTO ssh_certificates 
                   (user_id, cert_serial, public_key_fingerprint, expires_at, cert_content)
                   VALUES (%s, %s, %s, %s, %s)""",
                (user_id, cert_serial, public_key_fingerprint, expires_at, cert_content)
            )
            conn.commit()
    finally:
        conn.close()

# SSH 证书签发
def generate_ssh_certificate(user_id, username, public_key_content):
    """生成 SSH 证书"""
    try:
        # 生成证书序列号
        cert_serial = str(uuid.uuid4())
        
        # 计算过期时间
        expires_at = datetime.now() + timedelta(minutes=CERT_VALIDITY_MINUTES)
        
        # 创建临时文件存储公钥
        temp_pub_path = None
        cert_filename = None
        
        temp_pub_path = None
        cert_filename = None
        
        try:
            # 使用更可靠的方式创建临时文件
            import tempfile
            import os
            
            # 创建临时目录
            temp_dir = tempfile.mkdtemp()
            temp_pub_path = os.path.join(temp_dir, 'public_key.pub')
            # ssh-keygen会自动在公钥文件名后添加-cert.pub后缀
            cert_filename = temp_pub_path + '-cert.pub'
            
            # 确保公钥格式正确
            if not public_key_content.strip().startswith('ssh-'):
                raise Exception("无效的SSH公钥格式")
            
            # 写入公钥内容，确保有换行符
            with open(temp_pub_path, 'w') as f:
                f.write(public_key_content.strip() + '\n')
                f.flush()
                os.fsync(f.fileno())  # 强制同步到磁盘
            
            # 验证临时文件是否存在
            if not os.path.exists(temp_pub_path):
                raise Exception(f"临时公钥文件未创建: {temp_pub_path}")
            
            app.logger.info(f"临时公钥文件创建成功: {temp_pub_path}")
            
            # 验证文件内容
            with open(temp_pub_path, 'r') as f:
                content = f.read()
                if not content.strip():
                    raise Exception(f"临时公钥文件内容为空: {temp_pub_path}")
            
            app.logger.info(f"公钥内容验证成功，长度: {len(content)}")
            
            # 确保文件系统同步
            import time
            time.sleep(0.1)
            
            # 再次验证文件存在
            if not os.path.exists(temp_pub_path):
                raise Exception(f"临时公钥文件在同步后丢失: {temp_pub_path}")
            
            app.logger.info(f"文件同步验证成功")
            
            # 使用 ssh-keygen 签发证书
            cmd = [
                '/usr/bin/ssh-keygen', '-s', CA_KEY_PATH,
                '-I', f'{username}-{cert_serial[:8]}',
                '-n', username,
                '-V', f'+{CERT_VALIDITY_MINUTES}m',
                temp_pub_path
            ]
            
            app.logger.info(f"执行命令: {' '.join(cmd)}")
            
            # 在执行命令前再次验证文件存在
            if not os.path.exists(temp_pub_path):
                raise Exception(f"临时公钥文件在执行前丢失: {temp_pub_path}")
            
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
            
            app.logger.info(f"命令输出: stdout={result.stdout}, stderr={result.stderr}, returncode={result.returncode}")
            
            if result.returncode != 0:
                raise Exception(f"SSH 证书签发失败: {result.stderr}")
            
            # 检查证书文件是否生成
            expected_cert_file = temp_pub_path + '-cert.pub'
            app.logger.info(f"期望的证书文件路径: {expected_cert_file}")
            app.logger.info(f"证书文件是否存在: {os.path.exists(expected_cert_file)}")
            
            # 列出临时目录中的所有文件
            import glob
            temp_files = glob.glob(os.path.join(temp_dir, '*'))
            app.logger.info(f"临时目录中的所有文件: {temp_files}")
            
            # 查找实际的证书文件
            cert_files = [f for f in temp_files if f.endswith('-cert.pub')]
            if cert_files:
                cert_filename = cert_files[0]
                app.logger.info(f"找到证书文件: {cert_filename}")
            
            # 读取生成的证书
            if os.path.exists(cert_filename):
                with open(cert_filename, 'r') as cert_file:
                    cert_content = cert_file.read()
                app.logger.info(f"证书文件读取成功: {cert_filename}")
            else:
                raise Exception(f"证书文件未生成: {cert_filename}")
            
            return {
                'cert_serial': cert_serial,
                'cert_content': cert_content,
                'expires_at': expires_at
            }
            
        except Exception as e:
            app.logger.error(f"生成 SSH 证书失败: {e}")
            raise
        finally:
            # 清理临时目录
            if 'temp_dir' in locals() and os.path.exists(temp_dir):
                try:
                    import shutil
                    shutil.rmtree(temp_dir)
                    app.logger.info(f"临时目录已清理: {temp_dir}")
                except Exception as e:
                    app.logger.warning(f"清理临时目录失败: {e}")
                
    except Exception as e:
        app.logger.error(f"生成 SSH 证书失败: {e}")
        raise

# API 端点
@app.route('/issue_cert', methods=['POST'])
def issue_cert():
    """签发 SSH 证书"""
    try:
        data = request.get_json()
        user_id = data.get('user_id')
        public_key = data.get('public_key')
        
        if not user_id:
            return jsonify({'error': '用户ID是必需的'}), 400
        
        # 如果没有提供公钥，使用默认公钥
        if not public_key:
            public_key = 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQD58ukMnDuYJNx0Iw0G2bAn0R/+zSUqAShCRIQUVfygH8eTqcS6+7vm8KbhSijpiUqk1ejAp2zI1Gs9s5ZhtjWJi70PlN73vKBdI5uNk+vf2w97DL/9Ve8Nk7+LnhBWvmCogGEXA/uGy741YGNdjJkbG8v/69PEUGPCBnUUoTWm3ebQQLXCsnUOm2qMYZi0KklITYIbYY1I4ycUwjD/MCtrcfSSaYxbGxsKwcftsvUUh3PnuaksmMaUZiu5IHX5I71jcJpUVG2IDkECdvNnTnlBvqc88hhb/Evf/CvjbQVQ+Ijo5oH4OCtle4vB9qmLiiWSfQRVCrEUqGu8/GtcgXhT suhui@pass'
            app.logger.info(f"使用默认公钥为用户 {user_id} 签发证书")
        
        # 验证用户是否存在
        user = get_user_by_id(user_id)
        if not user:
            return jsonify({'error': '用户不存在'}), 404
        
        if user['status'] != 'active':
            return jsonify({'error': '用户状态不是活跃的'}), 403
        
        # 生成证书
        cert_info = generate_ssh_certificate(
            user_id=user_id,
            username=user['username'],
            public_key_content=public_key
        )
        
        # 保存证书记录
        save_ssh_certificate(
            user_id=user_id,
            cert_serial=cert_info['cert_serial'],
            public_key_fingerprint='unknown',
            expires_at=cert_info['expires_at'],
            cert_content=cert_info['cert_content']
        )
        
        return jsonify({
            'success': True,
            'message': 'SSH 证书签发成功',
            'certificate': {
                'serial': cert_info['cert_serial'],
                'content': cert_info['cert_content'],
                'expires_at': cert_info['expires_at'].isoformat(),
                'validity_minutes': CERT_VALIDITY_MINUTES
            }
        })
        
    except Exception as e:
        app.logger.error(f"签发证书失败: {e}")
        return jsonify({'error': '内部服务器错误'}), 500

# 健康检查
@app.route('/health', methods=['GET'])
def health_check():
    """健康检查端点"""
    return jsonify({
        'status': 'healthy',
        'service': 'ssh-cert-issuer',
        'timestamp': datetime.now().isoformat(),
        'ca_configured': os.path.exists(CA_KEY_PATH)
    })

@app.route('/ca_info', methods=['GET'])
def get_ca_info():
    """获取 CA 信息"""
    try:
        # 检查 CA 密钥是否存在
        ca_key_exists = os.path.exists(CA_KEY_PATH)
        
        if not ca_key_exists:
            return jsonify({
                'ca_configured': False,
                'message': 'CA 密钥文件不存在'
            })
        
        # 获取 CA 公钥信息
        ca_pub_path = f"{CA_KEY_PATH}.pub"
        if os.path.exists(ca_pub_path):
            try:
                with open(ca_pub_path, 'r') as f:
                    ca_pub_key = f.read().strip()
                
                return jsonify({
                    'ca_configured': True,
                    'public_key': ca_pub_key,
                    'cert_validity_minutes': CERT_VALIDITY_MINUTES
                })
            except Exception as e:
                app.logger.error(f"读取 CA 公钥失败: {e}")
                return jsonify({
                    'ca_configured': True,
                    'error': '无法读取 CA 公钥信息'
                })
        else:
            return jsonify({
                'ca_configured': True,
                'error': 'CA 公钥文件不存在'
            })
            
    except Exception as e:
        app.logger.error(f"获取 CA 信息失败: {e}")
        return jsonify({'error': '内部服务器错误'}), 500

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8000, debug=True) 