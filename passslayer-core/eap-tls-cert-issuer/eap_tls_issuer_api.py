#!/usr/bin/env python3
"""
PassSlayer EAP-TLS 证书签发服务
提供 EAP-TLS 证书签发和管理功能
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
from cryptography import x509
from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import load_pem_private_key

app = Flask(__name__)
CORS(app)

# 配置
DB_HOST = os.getenv('DB_HOST', 'db')
DB_PORT = os.getenv('DB_PORT', '5432')
DB_NAME = os.getenv('POSTGRES_DB')
DB_USER = os.getenv('POSTGRES_USER')
DB_PASSWORD = os.getenv('POSTGRES_PASSWORD')
CA_KEY_PATH = '/app/ca_keys/eap_tls_ca.key'
CA_CERT_PATH = '/app/ca_keys/eap_tls_ca.crt'
CERT_VALIDITY_DAYS = int(os.getenv('CERT_VALIDITY_DAYS', '30'))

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

def save_eap_tls_certificate(user_id, cert_serial, subject_name, expires_at, cert_content, private_key_content):
    """保存 EAP-TLS 证书记录"""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """INSERT INTO eap_tls_certificates 
                   (user_id, cert_serial, subject_name, expires_at, cert_content, private_key_content)
                   VALUES (%s, %s, %s, %s, %s, %s)""",
                (user_id, cert_serial, subject_name, expires_at, cert_content, private_key_content)
            )
            conn.commit()
    finally:
        conn.close()

# EAP-TLS 证书签发
def generate_eap_tls_certificate(user_id, username, common_name=None):
    """生成 EAP-TLS 证书"""
    try:
        # 生成证书序列号
        cert_serial = str(uuid.uuid4())
        
        # 计算过期时间
        expires_at = datetime.now() + timedelta(days=CERT_VALIDITY_DAYS)
        
        # 如果没有提供common_name，使用用户名
        if not common_name:
            common_name = f"{username}.eap-tls.passslayer.local"
        
        # 生成私钥
        private_key = rsa.generate_private_key(
            public_exponent=65537,
            key_size=2048,
        )
        
        # 创建证书主题
        subject = x509.Name([
            x509.NameAttribute(NameOID.COMMON_NAME, common_name),
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "PassSlayer"),
            x509.NameAttribute(NameOID.ORGANIZATIONAL_UNIT_NAME, "EAP-TLS"),
            x509.NameAttribute(NameOID.COUNTRY_NAME, "CN"),
        ])
        
        # 创建证书颁发者（使用CA证书）
        if os.path.exists(CA_CERT_PATH):
            with open(CA_CERT_PATH, 'rb') as f:
                ca_cert = x509.load_pem_x509_certificate(f.read())
            issuer = ca_cert.subject
        else:
            # 如果没有CA证书，使用自签名
            issuer = subject
        
        # 创建证书
        cert = x509.CertificateBuilder().subject_name(
            subject
        ).issuer_name(
            issuer
        ).public_key(
            private_key.public_key()
        ).serial_number(
            x509.random_serial_number()
        ).not_valid_before(
            datetime.now()
        ).not_valid_after(
            expires_at
        ).add_extension(
            x509.SubjectAlternativeName([
                x509.DNSName(common_name),
            ]),
            critical=False,
        ).add_extension(
            x509.KeyUsage(
                digital_signature=True,
                key_encipherment=True,
                key_agreement=True,
                key_cert_sign=False,
                crl_sign=False,
                content_commitment=False,
                data_encipherment=False,
                encipher_only=False,
                decipher_only=False,
            ),
            critical=True,
        ).add_extension(
            x509.ExtendedKeyUsage([
                x509.oid.ExtendedKeyUsageOID.CLIENT_AUTH,
            ]),
            critical=False,
        ).sign(
            private_key, hashes.SHA256()
        )
        
        # 序列化证书和私钥
        cert_pem = cert.public_bytes(serialization.Encoding.PEM)
        private_key_pem = private_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption()
        )
        
        app.logger.info(f"EAP-TLS证书生成成功: {common_name}")
        
        return {
            'cert_serial': cert_serial,
            'cert_content': cert_pem.decode('utf-8'),
            'private_key_content': private_key_pem.decode('utf-8'),
            'expires_at': expires_at,
            'common_name': common_name
        }
        
    except Exception as e:
        app.logger.error(f"生成 EAP-TLS 证书失败: {e}")
        raise

# API 端点
@app.route('/issue_cert', methods=['POST'])
def issue_cert():
    """签发 EAP-TLS 证书"""
    try:
        data = request.get_json()
        user_id = data.get('user_id')
        common_name = data.get('common_name')
        
        if not user_id:
            return jsonify({'error': '用户ID是必需的'}), 400
        
        # 验证用户是否存在
        user = get_user_by_id(user_id)
        if not user:
            return jsonify({'error': '用户不存在'}), 404
        
        if user['status'] != 'active':
            return jsonify({'error': '用户状态不是活跃的'}), 403
        
        # 生成证书
        cert_info = generate_eap_tls_certificate(
            user_id=user_id,
            username=user['username'],
            common_name=common_name
        )
        
        # 保存证书记录
        save_eap_tls_certificate(
            user_id=user_id,
            cert_serial=cert_info['cert_serial'],
            subject_name=cert_info['common_name'],
            expires_at=cert_info['expires_at'],
            cert_content=cert_info['cert_content'],
            private_key_content=cert_info['private_key_content']
        )
        
        return jsonify({
            'success': True,
            'message': 'EAP-TLS 证书签发成功',
            'certificate': {
                'serial': cert_info['cert_serial'],
                'cert_content': cert_info['cert_content'],
                'private_key_content': cert_info['private_key_content'],
                'expires_at': cert_info['expires_at'].isoformat(),
                'validity_days': CERT_VALIDITY_DAYS,
                'common_name': cert_info['common_name']
            }
        })
        
    except Exception as e:
        app.logger.error(f"签发证书失败: {e}")
        return jsonify({'error': '内部服务器错误'}), 500

@app.route('/certificates', methods=['GET'])
def get_certificates():
    """获取用户的 EAP-TLS 证书列表"""
    try:
        user_id = request.args.get('user_id')
        
        if not user_id:
            return jsonify({'error': '用户ID是必需的'}), 400
        
        conn = get_db_connection()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """SELECT cert_serial, subject_name, expires_at, created_at 
                       FROM eap_tls_certificates 
                       WHERE user_id = %s 
                       ORDER BY created_at DESC""",
                    (user_id,)
                )
                certificates = cur.fetchall()
                
                return jsonify({
                    'success': True,
                    'certificates': [
                        {
                            'serial': cert['cert_serial'],
                            'subject_name': cert['subject_name'],
                            'expires_at': cert['expires_at'].isoformat(),
                            'created_at': cert['created_at'].isoformat(),
                            'status': 'active' if cert['expires_at'] > datetime.now().replace(tzinfo=cert['expires_at'].tzinfo) else 'expired'
                        }
                        for cert in certificates
                    ]
                })
        finally:
            conn.close()
            
    except Exception as e:
        app.logger.error(f"获取证书列表失败: {e}")
        return jsonify({'error': '内部服务器错误'}), 500

@app.route('/certificates/<serial>', methods=['GET'])
def get_certificate(serial):
    """获取特定证书的详细信息"""
    try:
        conn = get_db_connection()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """SELECT cert_serial, subject_name, expires_at, cert_content, private_key_content, created_at 
                       FROM eap_tls_certificates 
                       WHERE cert_serial = %s""",
                    (serial,)
                )
                cert = cur.fetchone()
                
                if not cert:
                    return jsonify({'error': '证书不存在'}), 404
                
                return jsonify({
                    'success': True,
                    'certificate': {
                        'serial': cert['cert_serial'],
                        'subject_name': cert['subject_name'],
                        'expires_at': cert['expires_at'].isoformat(),
                        'cert_content': cert['cert_content'],
                        'private_key_content': cert['private_key_content'],
                        'created_at': cert['created_at'].isoformat(),
                        'status': 'active' if cert['expires_at'] > datetime.now().replace(tzinfo=cert['expires_at'].tzinfo) else 'expired'
                    }
                })
        finally:
            conn.close()
            
    except Exception as e:
        app.logger.error(f"获取证书详情失败: {e}")
        return jsonify({'error': '内部服务器错误'}), 500

@app.route('/certificates/<serial>/revoke', methods=['POST'])
def revoke_certificate(serial):
    """吊销证书"""
    try:
        conn = get_db_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "UPDATE eap_tls_certificates SET revoked_at = NOW() WHERE cert_serial = %s",
                    (serial,)
                )
                conn.commit()
                
                if cur.rowcount == 0:
                    return jsonify({'error': '证书不存在'}), 404
                
                return jsonify({
                    'success': True,
                    'message': '证书吊销成功'
                })
        finally:
            conn.close()
            
    except Exception as e:
        app.logger.error(f"吊销证书失败: {e}")
        return jsonify({'error': '内部服务器错误'}), 500

# 健康检查
@app.route('/health', methods=['GET'])
def health_check():
    """健康检查端点"""
    return jsonify({
        'status': 'healthy',
        'service': 'eap-tls-cert-issuer',
        'timestamp': datetime.now().isoformat(),
        'ca_configured': os.path.exists(CA_CERT_PATH) and os.path.exists(CA_KEY_PATH)
    })

@app.route('/ca_info', methods=['GET'])
def get_ca_info():
    """获取CA信息"""
    try:
        if os.path.exists(CA_CERT_PATH):
            with open(CA_CERT_PATH, 'r') as f:
                ca_cert_content = f.read()
            
            return jsonify({
                'success': True,
                'ca_certificate': ca_cert_content,
                'ca_configured': True
            })
        else:
            return jsonify({
                'success': True,
                'ca_configured': False,
                'message': 'CA证书未配置，使用自签名证书'
            })
    except Exception as e:
        app.logger.error(f"获取CA信息失败: {e}")
        return jsonify({'error': '内部服务器错误'}), 500

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8001, debug=True) 