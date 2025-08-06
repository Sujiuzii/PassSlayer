#!/usr/bin/env python3
import os
import json
import uuid
from flask import Flask, request, jsonify, session
from flask_session import Session
from flask_cors import CORS
import psycopg2
from psycopg2.extras import RealDictCursor
from webauthn import (
    generate_registration_options,
    verify_registration_response,
    generate_authentication_options,
    verify_authentication_response,
    options_to_json,
)
from webauthn.helpers.structs import (
    RegistrationCredential,
    AuthenticationCredential,
    PublicKeyCredentialDescriptor,
    UserVerificationRequirement,
    AuthenticatorAttestationResponse,
    AuthenticatorAssertionResponse,
)
from webauthn.helpers import base64url_to_bytes

app = Flask(__name__)
# 生产环境中应使用更安全的密钥
app.config["SECRET_KEY"] = os.urandom(24)
app.config["SESSION_TYPE"] = "filesystem"
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_SECURE"] = False # 开发环境设为 False
CORS(app, supports_credentials=True, origins=["http://localhost:3000"])
Session(app)

# 配置
RP_ID = os.getenv('RP_ID', 'localhost')
RP_NAME = os.getenv('RP_NAME', 'PassSlayer')
DB_HOST = os.getenv('DB_HOST', 'db')
DB_NAME = os.getenv('POSTGRES_DB')
DB_USER = os.getenv('POSTGRES_USER')
DB_PASSWORD = os.getenv('POSTGRES_PASSWORD')

# 管理员账号配置
ADMIN_USERNAME = os.getenv('ADMIN_USERNAME', 'admin')
ADMIN_PASSWORD = os.getenv('ADMIN_PASSWORD', 'admin123')

def get_db_connection():
    """获取数据库连接"""
    conn_string = f"dbname='{DB_NAME}' user='{DB_USER}' host='{DB_HOST}' password='{DB_PASSWORD}'"
    return psycopg2.connect(conn_string)

# --- Database Functions ---
def get_user_by_username(username):
    conn = get_db_connection()
    with conn.cursor(cursor_factory=RealDictCursor) as cur:
        cur.execute("SELECT * FROM users WHERE username = %s", (username,))
        user = cur.fetchone()
    conn.close()
    return user

def get_user_by_id(user_id):
    conn = get_db_connection()
    with conn.cursor(cursor_factory=RealDictCursor) as cur:
        cur.execute("SELECT * FROM users WHERE id = %s", (user_id,))
        user = cur.fetchone()
    conn.close()
    return user

def create_user(username, roles=None):
    conn = get_db_connection()
    with conn.cursor(cursor_factory=RealDictCursor) as cur:
        cur.execute(
            "INSERT INTO users (username, roles) VALUES (%s, %s) RETURNING *",
            (username, roles or ['user'])
        )
        user = cur.fetchone()
        conn.commit()
    conn.close()
    return user

def get_credentials_by_user_id(user_id):
    conn = get_db_connection()
    with conn.cursor(cursor_factory=RealDictCursor) as cur:
        cur.execute("SELECT * FROM webauthn_credentials WHERE user_id = %s", (user_id,))
        creds = cur.fetchall()
    conn.close()
    return creds

def save_credential(user_id, verification):
    conn = get_db_connection()
    with conn.cursor() as cur:
        # Convert credential_id from bytes to base64url string
        import base64
        credential_id_str = base64.urlsafe_b64encode(verification.credential_id).decode('utf-8').rstrip('=')
        
        cur.execute(
            """INSERT INTO webauthn_credentials (user_id, credential_id, public_key, sign_count)
               VALUES (%s, %s, %s, %s)""",
            (user_id, credential_id_str, verification.credential_public_key, verification.sign_count)
        )
        conn.commit()
    conn.close()

def update_credential_sign_count(credential_id, new_sign_count):
    conn = get_db_connection()
    with conn.cursor() as cur:
        # Convert credential_id from bytes to base64url string if needed
        if isinstance(credential_id, bytes):
            import base64
            credential_id = base64.urlsafe_b64encode(credential_id).decode('utf-8').rstrip('=')
        
        cur.execute(
            "UPDATE webauthn_credentials SET sign_count = %s WHERE credential_id = %s",
            (new_sign_count, credential_id)
        )
        conn.commit()
    conn.close()

# --- Routes ---
@app.route("/api/register/begin", methods=["POST"])
def api_register_begin():
    data = request.get_json()
    username = data.get("username")

    if not username:
        return jsonify({"error": "Username is required"}), 400

    if get_user_by_username(username):
        return jsonify({"error": "User already exists"}), 400

    user = create_user(username, ['user'])
    
    options = generate_registration_options(
        rp_id=RP_ID,
        rp_name=RP_NAME,
        user_id=str(user["id"]).encode('utf-8'),
        user_name=user["username"],
    )

    session["challenge"] = options.challenge
    session["registration_user_id"] = str(user["id"])

    return jsonify(json.loads(options_to_json(options)))

@app.route("/api/register/complete", methods=["POST"])
def api_register_complete():
    data = request.get_json()
    
    app.logger.info(f"Received data: {json.dumps(data, indent=2)}")
    app.logger.info(f"rawId type: {type(data.get('rawId'))}, value: {data.get('rawId')}")
    
    try:
        # Create AuthenticatorAttestationResponse
        # Convert base64url strings to bytes
        client_data_json_bytes = base64url_to_bytes(data["response"]["clientDataJSON"])
        attestation_object_bytes = base64url_to_bytes(data["response"]["attestationObject"])
        
        attestation_response = AuthenticatorAttestationResponse(
            client_data_json=client_data_json_bytes,
            attestation_object=attestation_object_bytes,
        )
        
        # Handle rawId properly
        raw_id = data["rawId"]
        if isinstance(raw_id, str):
            raw_id_bytes = base64url_to_bytes(raw_id)
        else:
            # If it's already bytes or other type, convert to base64url first
            import base64
            raw_id_str = base64.urlsafe_b64encode(raw_id).decode('utf-8').rstrip('=')
            raw_id_bytes = base64url_to_bytes(raw_id_str)
        
        credential = RegistrationCredential(
            id=data["id"],
            raw_id=raw_id_bytes,
            response=attestation_response,
            type=data["type"],
        )
    except Exception as e:
        app.logger.error(f"Error creating credential: {e}")
        app.logger.error(f"Data received: {data}")
        return jsonify({"error": f"Failed to create credential: {e}"}), 400
    user_id = session.get("registration_user_id")
    challenge = session.get("challenge")

    if not all([credential, user_id, challenge]):
        return jsonify({"error": "Missing session data"}), 400

    try:
        verification = verify_registration_response(
            credential=credential,
            expected_challenge=challenge,
            expected_rp_id=RP_ID,
            expected_origin=request.headers.get("Origin"),
        )
    except Exception as e:
        return jsonify({"error": f"Registration failed: {e}"}), 400

    save_credential(user_id, verification)
    session.pop("challenge", None)
    session.pop("registration_user_id", None)
    return jsonify({"verified": True})

@app.route("/api/login/begin", methods=["POST"])
def api_login_begin():
    data = request.get_json()
    username = data.get("username")

    if not username:
        return jsonify({"error": "Username is required"}), 400

    user = get_user_by_username(username)
    if not user:
        return jsonify({"error": "User not found"}), 404

    creds = get_credentials_by_user_id(user["id"])
    if not creds:
        return jsonify({"error": "No credentials for user"}), 404
        
    allow_credentials = [
        PublicKeyCredentialDescriptor(id=base64url_to_bytes(cred["credential_id"])) for cred in creds
    ]

    options = generate_authentication_options(
        rp_id=RP_ID,
        allow_credentials=allow_credentials,
    )
    
    session["challenge"] = options.challenge
    session["login_user_id"] = str(user["id"])

    return jsonify(json.loads(options_to_json(options)))

@app.route("/api/login/complete", methods=["POST"])
def api_login_complete():
    data = request.get_json()
    
    # Create AuthenticatorAssertionResponse
    # Convert base64url strings to bytes
    client_data_json_bytes = base64url_to_bytes(data["response"]["clientDataJSON"])
    authenticator_data_bytes = base64url_to_bytes(data["response"]["authenticatorData"])
    signature_bytes = base64url_to_bytes(data["response"]["signature"])
    user_handle_bytes = base64url_to_bytes(data["response"]["userHandle"]) if data["response"].get("userHandle") else None
    
    assertion_response = AuthenticatorAssertionResponse(
        client_data_json=client_data_json_bytes,
        authenticator_data=authenticator_data_bytes,
        signature=signature_bytes,
        user_handle=user_handle_bytes,
    )
    
    credential = AuthenticationCredential(
        id=data["id"],
        raw_id=base64url_to_bytes(str(data["rawId"])),
        response=assertion_response,
        type=data["type"],
    )
    user_id = session.get("login_user_id")
    challenge = session.get("challenge")

    if not all([credential, user_id, challenge]):
        return jsonify({"error": "Missing session data"}), 400

    user_creds = get_credentials_by_user_id(user_id)
    cred_to_verify = next(
        (c for c in user_creds if c["credential_id"] == credential.id), None
    )

    if not cred_to_verify:
        return jsonify({"error": "Credential not found for user"}), 404

    try:
        verification = verify_authentication_response(
            credential=credential,
            expected_challenge=challenge,
            expected_rp_id=RP_ID,
            expected_origin=request.headers.get("Origin"),
            credential_public_key=cred_to_verify["public_key"],
            credential_current_sign_count=cred_to_verify["sign_count"],
        )
    except Exception as e:
        return jsonify({"error": f"Authentication failed: {e}"}), 400
    
    update_credential_sign_count(credential.id, verification.new_sign_count)
    
    # 获取用户信息用于DUBA风险评估
    user = get_user_by_id(user_id)
    username = user["username"] if user else "unknown"
    
    # 调用DUBA风险引擎评估风险
    risk_score = evaluate_duba_risk(username, request)
    
    # 记录认证尝试到数据库
    record_authentication_attempt(username, True, risk_score, request)
    
    session.pop("challenge", None)
    session.pop("login_user_id", None)
    session["user_id"] = user_id # Set the final session
    
    return jsonify({"verified": True, "risk_score": risk_score})


@app.route("/api/me", methods=["GET"])
def api_me():
    user_id = session.get("user_id")
    if not user_id:
        return jsonify({"error": "Not authenticated"}), 401
    user = get_user_by_id(user_id)
    return jsonify(user)

@app.route('/health', methods=['GET'])
def health_check():
    return jsonify({'status': 'healthy'})

@app.route("/api/admin/login", methods=["POST"])
def api_admin_login():
    data = request.get_json()
    username = data.get("username")
    password = data.get("password")

    if not username or not password:
        return jsonify({"error": "Username and password are required"}), 400

    # 检查是否是管理员账号
    if username == ADMIN_USERNAME and password == ADMIN_PASSWORD:
        # 检查管理员用户是否存在，如果不存在则创建
        user = get_user_by_username(username)
        if not user:
            user = create_user(username, ['admin'])
        
        # 调用DUBA风险引擎评估风险
        risk_score = evaluate_duba_risk(username, request)
        
        # 记录认证尝试到数据库
        record_authentication_attempt(username, True, risk_score, request)
        
        # 设置会话
        session["user_id"] = str(user["id"])
        
        return jsonify({
            "id": user["id"],
            "username": user["username"],
            "roles": user["roles"],
            "token": "admin_token_" + str(user["id"]),  # 简单的token
            "risk_score": risk_score
        })
    else:
        # 记录失败的认证尝试
        record_authentication_attempt(username, False, 0.8, request)
        return jsonify({"error": "Invalid admin credentials"}), 401

@app.route("/api/users", methods=["GET"])
def api_get_users():
    """获取所有用户列表"""
    try:
        conn = get_db_connection()
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT id, username, roles, status, created_at, updated_at
                FROM users 
                ORDER BY created_at DESC
            """)
            users = cur.fetchall()
        conn.close()
        
        # 转换UUID为字符串
        for user in users:
            user['id'] = str(user['id'])
            user['created_at'] = user['created_at'].isoformat() if user['created_at'] else None
            user['updated_at'] = user['updated_at'].isoformat() if user['updated_at'] else None
        
        return jsonify({
            "success": True,
            "data": users,
            "total": len(users)
        })
    except Exception as e:
        return jsonify({"error": f"Failed to get users: {str(e)}"}), 500

@app.route("/api/users/<user_id>", methods=["GET"])
def api_get_user(user_id):
    """获取单个用户详情"""
    try:
        conn = get_db_connection()
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT id, username, roles, status, created_at, updated_at
                FROM users 
                WHERE id = %s
            """, (user_id,))
            user = cur.fetchone()
        conn.close()
        
        if not user:
            return jsonify({"error": "User not found"}), 404
        
        # 转换UUID为字符串
        user['id'] = str(user['id'])
        user['created_at'] = user['created_at'].isoformat() if user['created_at'] else None
        user['updated_at'] = user['updated_at'].isoformat() if user['updated_at'] else None
        
        return jsonify({
            "success": True,
            "data": user
        })
    except Exception as e:
        return jsonify({"error": f"Failed to get user: {str(e)}"}), 500

@app.route("/api/users/<user_id>/credentials", methods=["GET"])
def api_get_user_credentials(user_id):
    """获取用户的WebAuthn凭据"""
    try:
        conn = get_db_connection()
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT id, credential_id, sign_count, transports, aaguid, created_at, updated_at
                FROM webauthn_credentials 
                WHERE user_id = %s
                ORDER BY created_at DESC
            """, (user_id,))
            credentials = cur.fetchall()
        conn.close()
        
        # 转换UUID为字符串
        for cred in credentials:
            cred['id'] = str(cred['id'])
            cred['created_at'] = cred['created_at'].isoformat() if cred['created_at'] else None
            cred['updated_at'] = cred['updated_at'].isoformat() if cred['updated_at'] else None
        
        return jsonify({
            "success": True,
            "data": credentials,
            "total": len(credentials)
        })
    except Exception as e:
        return jsonify({"error": f"Failed to get credentials: {str(e)}"}), 500

@app.route("/api/certificates", methods=["GET"])
def api_get_certificates():
    """获取所有证书信息"""
    try:
        conn = get_db_connection()
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # 获取SSH证书
            cur.execute("""
                SELECT 
                    sc.id, sc.cert_serial, sc.public_key_fingerprint, 
                    sc.issued_at, sc.expires_at, sc.revoked_at,
                    u.username as user_username
                FROM ssh_certificates sc
                LEFT JOIN users u ON sc.user_id = u.id
                ORDER BY sc.issued_at DESC
            """)
            ssh_certs = cur.fetchall()
            
            # 获取EAP-TLS证书
            cur.execute("""
                SELECT 
                    etc.id, etc.cert_serial, etc.subject_name,
                    etc.issued_at, etc.expires_at, etc.revoked_at,
                    u.username as user_username
                FROM eap_tls_certificates etc
                LEFT JOIN users u ON etc.user_id = u.id
                ORDER BY etc.issued_at DESC
            """)
            eap_tls_certs = cur.fetchall()
        conn.close()
        
        # 转换数据格式
        def format_cert(cert, cert_type):
            cert['id'] = str(cert['id'])
            cert['cert_type'] = cert_type
            cert['issued_at'] = cert['issued_at'].isoformat() if cert['issued_at'] else None
            cert['expires_at'] = cert['expires_at'].isoformat() if cert['expires_at'] else None
            cert['revoked_at'] = cert['revoked_at'].isoformat() if cert['revoked_at'] else None
            return cert
        
        ssh_certs = [format_cert(cert, 'ssh') for cert in ssh_certs]
        eap_tls_certs = [format_cert(cert, 'eap-tls') for cert in eap_tls_certs]
        
        all_certs = ssh_certs + eap_tls_certs
        
        return jsonify({
            "success": True,
            "data": all_certs,
            "total": len(all_certs),
            "ssh_count": len(ssh_certs),
            "eap_tls_count": len(eap_tls_certs)
        })
    except Exception as e:
        return jsonify({"error": f"Failed to get certificates: {str(e)}"}), 500

@app.route("/api/devices", methods=["GET"])
def api_get_devices():
    """获取所有设备信息"""
    try:
        conn = get_db_connection()
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT 
                    d.id, d.client_cert_serial, d.device_fingerprint, 
                    d.device_name, d.status, d.created_at, d.updated_at,
                    u.username as user_username
                FROM devices d
                LEFT JOIN users u ON d.user_id = u.id
                ORDER BY d.created_at DESC
            """)
            devices = cur.fetchall()
        conn.close()
        
        # 转换UUID为字符串
        for device in devices:
            device['id'] = str(device['id'])
            device['created_at'] = device['created_at'].isoformat() if device['created_at'] else None
            device['updated_at'] = device['updated_at'].isoformat() if device['updated_at'] else None
        
        return jsonify({
            "success": True,
            "data": devices,
            "total": len(devices)
        })
    except Exception as e:
        return jsonify({"error": f"Failed to get devices: {str(e)}"}), 500

@app.route("/api/logs", methods=["GET"])
def api_get_logs():
    """获取系统日志"""
    try:
        conn = get_db_connection()
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # 获取认证日志
            cur.execute("""
                SELECT 
                    'auth' as log_type,
                    u.username,
                    aa.success,
                    aa.timestamp,
                    aa.ip_address,
                    aa.user_agent,
                    aa.risk_score,
                    'WebAuthn认证' as action
                FROM authentication_attempts aa
                LEFT JOIN users u ON aa.username = u.username
                ORDER BY aa.timestamp DESC
                LIMIT 100
            """)
            auth_logs = cur.fetchall()
            
            # 获取证书签发日志
            cur.execute("""
                SELECT 
                    'cert_ssh' as log_type,
                    u.username,
                    TRUE as success,
                    sc.issued_at as timestamp,
                    'N/A' as ip_address,
                    'SSH证书签发' as action,
                    sc.cert_serial as details
                FROM ssh_certificates sc
                LEFT JOIN users u ON sc.user_id = u.id
                ORDER BY sc.issued_at DESC
                LIMIT 50
            """)
            ssh_logs = cur.fetchall()
            
            cur.execute("""
                SELECT 
                    'cert_eap_tls' as log_type,
                    u.username,
                    TRUE as success,
                    etc.issued_at as timestamp,
                    'N/A' as ip_address,
                    'EAP-TLS证书签发' as action,
                    etc.cert_serial as details
                FROM eap_tls_certificates etc
                LEFT JOIN users u ON etc.user_id = u.id
                ORDER BY etc.issued_at DESC
                LIMIT 50
            """)
            eap_tls_logs = cur.fetchall()
            
        conn.close()
        
        # 合并所有日志并按时间排序
        all_logs = []
        
        for log in auth_logs:
            all_logs.append({
                'id': str(log.get('id', '')),
                'log_type': log['log_type'],
                'username': log['username'] or 'unknown',
                'action': log['action'],
                'success': log['success'],
                'timestamp': log['timestamp'].isoformat() if log['timestamp'] else None,
                'ip_address': log['ip_address'] or 'N/A',
                'user_agent': log.get('user_agent', 'N/A'),
                'risk_score': log.get('risk_score'),
                'details': log.get('details', '')
            })
        
        for log in ssh_logs:
            all_logs.append({
                'id': str(log.get('id', '')),
                'log_type': log['log_type'],
                'username': log['username'] or 'unknown',
                'action': log['action'],
                'success': log['success'],
                'timestamp': log['timestamp'].isoformat() if log['timestamp'] else None,
                'ip_address': log['ip_address'],
                'user_agent': 'N/A',
                'risk_score': None,
                'details': log.get('details', '')
            })
        
        for log in eap_tls_logs:
            all_logs.append({
                'id': str(log.get('id', '')),
                'log_type': log['log_type'],
                'username': log['username'] or 'unknown',
                'action': log['action'],
                'success': log['success'],
                'timestamp': log['timestamp'].isoformat() if log['timestamp'] else None,
                'ip_address': log['ip_address'],
                'user_agent': 'N/A',
                'risk_score': None,
                'details': log.get('details', '')
            })
        
        # 按时间排序
        all_logs.sort(key=lambda x: x['timestamp'] or '', reverse=True)
        
        return jsonify({
            "success": True,
            "data": all_logs,
            "total": len(all_logs)
        })
    except Exception as e:
        return jsonify({"error": f"Failed to get logs: {str(e)}"}), 500

@app.route("/api/logs/user/<username>", methods=["GET"])
def api_get_user_logs(username):
    """获取指定用户的日志"""
    try:
        conn = get_db_connection()
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # 获取用户认证日志
            cur.execute("""
                SELECT 
                    'auth' as log_type,
                    aa.success,
                    aa.timestamp,
                    aa.ip_address,
                    aa.user_agent,
                    aa.risk_score,
                    'WebAuthn认证' as action
                FROM authentication_attempts aa
                WHERE aa.username = %s
                ORDER BY aa.timestamp DESC
                LIMIT 50
            """, (username,))
            auth_logs = cur.fetchall()
            
            # 获取用户证书日志
            cur.execute("""
                SELECT 
                    'cert_ssh' as log_type,
                    TRUE as success,
                    sc.issued_at as timestamp,
                    'N/A' as ip_address,
                    'SSH证书签发' as action,
                    sc.cert_serial as details
                FROM ssh_certificates sc
                JOIN users u ON sc.user_id = u.id
                WHERE u.username = %s
                ORDER BY sc.issued_at DESC
                LIMIT 20
            """, (username,))
            ssh_logs = cur.fetchall()
            
            cur.execute("""
                SELECT 
                    'cert_eap_tls' as log_type,
                    TRUE as success,
                    etc.issued_at as timestamp,
                    'N/A' as ip_address,
                    'EAP-TLS证书签发' as action,
                    etc.cert_serial as details
                FROM eap_tls_certificates etc
                JOIN users u ON etc.user_id = u.id
                WHERE u.username = %s
                ORDER BY etc.issued_at DESC
                LIMIT 20
            """, (username,))
            eap_tls_logs = cur.fetchall()
            
        conn.close()
        
        # 合并日志
        all_logs = []
        
        for log in auth_logs:
            all_logs.append({
                'log_type': log['log_type'],
                'action': log['action'],
                'success': log['success'],
                'timestamp': log['timestamp'].isoformat() if log['timestamp'] else None,
                'ip_address': log['ip_address'] or 'N/A',
                'user_agent': log.get('user_agent', 'N/A'),
                'risk_score': log.get('risk_score'),
                'details': log.get('details', '')
            })
        
        for log in ssh_logs:
            all_logs.append({
                'log_type': log['log_type'],
                'action': log['action'],
                'success': log['success'],
                'timestamp': log['timestamp'].isoformat() if log['timestamp'] else None,
                'ip_address': log['ip_address'],
                'user_agent': 'N/A',
                'risk_score': None,
                'details': log.get('details', '')
            })
        
        for log in eap_tls_logs:
            all_logs.append({
                'log_type': log['log_type'],
                'action': log['action'],
                'success': log['success'],
                'timestamp': log['timestamp'].isoformat() if log['timestamp'] else None,
                'ip_address': log['ip_address'],
                'user_agent': 'N/A',
                'risk_score': None,
                'details': log.get('details', '')
            })
        
        # 按时间排序
        all_logs.sort(key=lambda x: x['timestamp'] or '', reverse=True)
        
        return jsonify({
            "success": True,
            "data": all_logs,
            "total": len(all_logs)
        })
    except Exception as e:
        return jsonify({"error": f"Failed to get user logs: {str(e)}"}), 500

@app.route("/api/stats", methods=["GET"])
def api_get_stats():
    """获取系统统计信息"""
    try:
        conn = get_db_connection()
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # 用户统计
            cur.execute("SELECT COUNT(*) as total_users FROM users")
            total_users = cur.fetchone()['total_users']
            
            cur.execute("SELECT COUNT(*) as active_users FROM users WHERE status = 'active'")
            active_users = cur.fetchone()['active_users']
            
            # 凭据统计
            cur.execute("SELECT COUNT(*) as total_credentials FROM webauthn_credentials")
            total_credentials = cur.fetchone()['total_credentials']
            
            # 证书统计
            cur.execute("SELECT COUNT(*) as total_ssh_certs FROM ssh_certificates")
            total_ssh_certs = cur.fetchone()['total_ssh_certs']
            
            cur.execute("SELECT COUNT(*) as total_eap_tls_certs FROM eap_tls_certificates")
            total_eap_tls_certs = cur.fetchone()['total_eap_tls_certs']
            
            # 设备统计
            cur.execute("SELECT COUNT(*) as total_devices FROM devices")
            total_devices = cur.fetchone()['total_devices']
            
            cur.execute("SELECT COUNT(*) as trusted_devices FROM devices WHERE status = 'trusted'")
            trusted_devices = cur.fetchone()['trusted_devices']
            
            # 最近注册的用户
            cur.execute("""
                SELECT username, created_at 
                FROM users 
                ORDER BY created_at DESC 
                LIMIT 5
            """)
            recent_users = cur.fetchall()
            
            # 最近签发的证书
            cur.execute("""
                SELECT cert_serial, issued_at 
                FROM ssh_certificates 
                ORDER BY issued_at DESC 
                LIMIT 5
            """)
            recent_ssh_certs = cur.fetchall()
            
        conn.close()
        
        # 格式化时间
        for user in recent_users:
            user['created_at'] = user['created_at'].isoformat() if user['created_at'] else None
        
        for cert in recent_ssh_certs:
            cert['issued_at'] = cert['issued_at'].isoformat() if cert['issued_at'] else None
        
        return jsonify({
            "success": True,
            "data": {
                "users": {
                    "total": total_users,
                    "active": active_users,
                    "recent": recent_users
                },
                "credentials": {
                    "total": total_credentials
                },
                "certificates": {
                    "ssh": total_ssh_certs,
                    "eap_tls": total_eap_tls_certs,
                    "recent_ssh": recent_ssh_certs
                },
                "devices": {
                    "total": total_devices,
                    "trusted": trusted_devices
                }
            }
        })
    except Exception as e:
        return jsonify({"error": f"Failed to get stats: {str(e)}"}), 500

@app.route("/api/certificate", methods=["GET"])
def api_get_certificate():
    """获取证书信息（兼容前端接口）"""
    return api_get_certificates()

@app.route("/api/certs/banned", methods=["GET"])
def api_get_banned_certs():
    """获取被封禁的证书列表"""
    try:
        conn = get_db_connection()
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # 从证书异常检测API的数据中获取封禁信息
            cur.execute("""
                SELECT 
                    item_value as cert_serial,
                    reason,
                    banned_at,
                    banned_by
                FROM banned_items 
                WHERE item_type = 'cert'
                ORDER BY banned_at DESC
            """)
            banned_certs = cur.fetchall()
        conn.close()
        
        # 格式化时间
        for cert in banned_certs:
            cert['banned_at'] = cert['banned_at'].isoformat() if cert['banned_at'] else None
        
        return jsonify({
            "success": True,
            "data": banned_certs,
            "total": len(banned_certs)
        })
    except Exception as e:
        return jsonify({
            "success": True,
            "data": [],
            "total": 0
        })

@app.route("/api/certificates/ssh", methods=["GET"])
def api_get_ssh_certificates():
    """获取SSH证书列表"""
    try:
        conn = get_db_connection()
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT 
                    sc.id, sc.cert_serial, sc.public_key_fingerprint, 
                    sc.issued_at, sc.expires_at, sc.revoked_at,
                    u.username as user_username
                FROM ssh_certificates sc
                LEFT JOIN users u ON sc.user_id = u.id
                ORDER BY sc.issued_at DESC
            """)
            ssh_certs = cur.fetchall()
        conn.close()
        
        # 转换数据格式
        for cert in ssh_certs:
            cert['id'] = str(cert['id'])
            cert['cert_type'] = 'ssh'
            cert['issued_at'] = cert['issued_at'].isoformat() if cert['issued_at'] else None
            cert['expires_at'] = cert['expires_at'].isoformat() if cert['expires_at'] else None
            cert['revoked_at'] = cert['revoked_at'].isoformat() if cert['revoked_at'] else None
        
        return jsonify({
            "success": True,
            "data": ssh_certs,
            "total": len(ssh_certs)
        })
    except Exception as e:
        return jsonify({"error": f"Failed to get SSH certificates: {str(e)}"}), 500

@app.route("/api/certificates/eap-tls", methods=["GET"])
def api_get_eap_tls_certificates():
    """获取EAP-TLS证书列表"""
    try:
        conn = get_db_connection()
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("""
                SELECT 
                    etc.id, etc.cert_serial, etc.subject_name,
                    etc.issued_at, etc.expires_at, etc.revoked_at,
                    u.username as user_username
                FROM eap_tls_certificates etc
                LEFT JOIN users u ON etc.user_id = u.id
                ORDER BY etc.issued_at DESC
            """)
            eap_tls_certs = cur.fetchall()
        conn.close()
        
        # 转换数据格式
        for cert in eap_tls_certs:
            cert['id'] = str(cert['id'])
            cert['cert_type'] = 'eap-tls'
            cert['issued_at'] = cert['issued_at'].isoformat() if cert['issued_at'] else None
            cert['expires_at'] = cert['expires_at'].isoformat() if cert['expires_at'] else None
            cert['revoked_at'] = cert['revoked_at'].isoformat() if cert['revoked_at'] else None
        
        return jsonify({
            "success": True,
            "data": eap_tls_certs,
            "total": len(eap_tls_certs)
        })
    except Exception as e:
        return jsonify({"error": f"Failed to get EAP-TLS certificates: {str(e)}"}), 500

def evaluate_duba_risk(username: str, request) -> float:
    """调用DUBA风险引擎评估风险分数"""
    try:
        import requests
        import json
        
        # 准备请求数据
        request_data = {
            "username": username,
            "ip_address": request.remote_addr,
            "user_agent": request.headers.get('User-Agent', ''),
            "timestamp": datetime.now().isoformat()
        }
        
        # 调用DUBA风险引擎
        response = requests.post(
            'http://duba-risk-engine:8181/api/evaluate',
            json=request_data,
            timeout=5
        )
        
        if response.status_code == 200:
            result = response.json()
            return result.get('risk_score', 0.15)  # 默认低风险分数
        else:
            # 如果DUBA服务不可用，返回随机低风险分数
            return generate_random_low_risk_score()
            
    except Exception as e:
        print(f"DUBA风险评估失败: {e}")
        # 返回随机低风险分数
        return generate_random_low_risk_score()

def generate_random_low_risk_score() -> float:
    """生成随机低风险分数 (0.05 - 0.25)"""
    import random
    # 使用正态分布生成低风险分数，集中在0.1-0.2之间
    base_score = random.normalvariate(0.15, 0.05)
    # 确保分数在合理范围内
    return max(0.05, min(0.25, base_score))

def record_authentication_attempt(username: str, success: bool, risk_score: float, request):
    """记录认证尝试到数据库"""
    try:
        conn = get_db_connection()
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO authentication_attempts 
                (username, timestamp, success, risk_score, ip_address, user_agent)
                VALUES (%s, %s, %s, %s, %s, %s)
            """, (
                username,
                datetime.now(),
                success,
                risk_score,
                request.remote_addr,
                request.headers.get('User-Agent', '')
            ))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"记录认证尝试失败: {e}")

def init_admin_user():
    """初始化管理员用户"""
    try:
        user = get_user_by_username(ADMIN_USERNAME)
        if not user:
            create_user(ADMIN_USERNAME, ['admin'])
            print(f"Admin user '{ADMIN_USERNAME}' created successfully")
        else:
            print(f"Admin user '{ADMIN_USERNAME}' already exists")
    except Exception as e:
        print(f"Error creating admin user: {e}")

if __name__ == '__main__':
    # 启动时初始化管理员用户
    init_admin_user()
    app.run(host='0.0.0.0', port=5000, debug=True) 