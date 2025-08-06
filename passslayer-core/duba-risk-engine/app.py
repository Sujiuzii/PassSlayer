#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
DUBA (Dynamic User Behavior Authentication) 风险评估引擎
实现动态用户行为认证算法，替代OPA策略引擎
"""

from flask import Flask, request, jsonify
from flask_sqlalchemy import SQLAlchemy
import numpy as np
import json
import math
import time
import logging
import os
from datetime import datetime, timedelta
from typing import Dict, List, Tuple, Optional
import hashlib
import ipaddress
from user_agents import parse
import geoip2.database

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

# DUBA配置参数
class DUBAConfig:
    # 基础阈值配置
    DEFAULT_TRUST_THRESHOLD = 0.7  # τ - 认证决策阈值
    MIN_TRUST_FACTORS = 3  # m - 成功认证所需的最小因素数量
    LAMBDA_UPDATE_RATE = 0.1  # λ - 参数更新率
    
    # 权重边界
    W_MIN_RATIO = 0.05  # 最小权重比例
    W_MAX_RATIO = 0.4   # 最大权重比例
    
    # 时间窗口配置
    BEHAVIOR_ANALYSIS_WINDOW = 30  # 天
    RISK_ASSESSMENT_WINDOW = 24    # 小时

# 数据模型
class UserProfile(db.Model):
    """用户档案"""
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(100), unique=True, nullable=False, index=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    last_login = db.Column(db.DateTime)
    is_active = db.Column(db.Boolean, default=True)

class AuthenticationAttempt(db.Model):
    """认证尝试记录"""
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(100), nullable=False, index=True)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow, index=True)
    success = db.Column(db.Boolean, nullable=False)
    risk_score = db.Column(db.Float)
    
    # 因素数据
    ip_address = db.Column(db.String(45))
    user_agent = db.Column(db.Text)
    device_fingerprint = db.Column(db.String(64))
    geolocation = db.Column(db.String(100))
    isp = db.Column(db.String(100))
    
    # 行为数据
    login_time_pattern = db.Column(db.Float)  # 小时数值
    session_duration = db.Column(db.Integer)  # 秒
    
    # MFA相关
    mfa_required = db.Column(db.Boolean, default=False)
    mfa_success = db.Column(db.Boolean)

class UserBehaviorProfile(db.Model):
    """用户行为档案"""
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(100), nullable=False, index=True)
    
    # 动态权重 (JSON格式存储)
    factor_weights = db.Column(db.Text)  # {"ip": 0.2, "device": 0.3, ...}
    
    # 历史行为模式
    typical_ips = db.Column(db.Text)  # JSON列表
    typical_devices = db.Column(db.Text)  # JSON列表
    typical_locations = db.Column(db.Text)  # JSON列表
    typical_login_times = db.Column(db.Text)  # JSON列表 (小时)
    
    # 更新时间
    updated_at = db.Column(db.DateTime, default=datetime.utcnow)

class DUBARiskEngine:
    """DUBA风险评估引擎"""
    
    def __init__(self):
        self.config = DUBAConfig()
        self.factors = [
            'ip_address',
            'device_fingerprint', 
            'geolocation',
            'isp',
            'login_time_pattern'
        ]
        
    def collect_factors(self, request_data: Dict) -> Dict:
        """收集认证因素数据"""
        factors = {}
        
        # IP地址因素
        ip = request_data.get('ip_address', request.remote_addr)
        factors['ip_address'] = self._normalize_ip(ip)
        
        # 设备指纹因素
        user_agent = request_data.get('user_agent', request.headers.get('User-Agent', ''))
        factors['device_fingerprint'] = self._generate_device_fingerprint(user_agent)
        
        # 地理位置因素 
        factors['geolocation'] = self._get_geolocation(ip)
        
        # ISP因素
        factors['isp'] = self._get_isp(ip)
        
        # 登录时间模式因素
        factors['login_time_pattern'] = self._get_time_pattern()
        
        return factors
    
    def calculate_risk_scores(self, username: str, factors: Dict) -> Dict:
        """计算每个因素的风险分数"""
        risk_scores = {}
        
        # 获取用户历史行为档案
        behavior_profile = self._get_user_behavior_profile(username)
        
        for factor_name, factor_value in factors.items():
            # 使用类贝叶斯方法计算风险分数
            risk_score = self._calculate_factor_risk_score(
                username, factor_name, factor_value, behavior_profile
            )
            risk_scores[factor_name] = risk_score
            
        return risk_scores
    
    def _calculate_factor_risk_score(self, username: str, factor_name: str, 
                                   factor_value: str, behavior_profile: Dict) -> float:
        """计算单个因素的风险分数"""
        try:
            # 获取历史数据进行概率计算
            historical_data = self._get_historical_factor_data(username, factor_name)
            
            if not historical_data:
                # 没有历史数据时，使用随机低风险分数
                return self._generate_random_low_risk_score()
            
            # 计算P(xi|u) - 给定用户观察到该因素的概率
            p_factor_given_user = self._calculate_factor_probability(
                factor_value, historical_data['legitimate']
            )
            
            # 计算P(A|xi,u) - 给定因素和用户的攻击概率
            p_attack_given_factor = self._calculate_attack_probability(
                factor_value, historical_data['attacks'], historical_data['legitimate']
            )
            
            # 先验概率
            p_attack = 0.01  # 假设1%的登录是攻击
            p_user = 1.0 / 1000  # 假设系统有1000个用户
            
            # 贝叶斯公式计算风险分数
            if p_factor_given_user > 0:
                # ri = 1 - P(A|xi,u)
                risk_score = 1.0 - p_attack_given_factor
            else:
                # 未见过的因素给随机低风险分数
                risk_score = self._generate_random_low_risk_score()
            
            return max(0.0, min(1.0, risk_score))
            
        except Exception as e:
            logger.error(f"计算因素 {factor_name} 风险分数错误: {e}")
            return self._generate_random_low_risk_score()
    
    def _generate_random_low_risk_score(self) -> float:
        """生成随机低风险分数 (0.05 - 0.25)"""
        import random
        # 使用正态分布生成低风险分数，集中在0.1-0.2之间
        base_score = random.normalvariate(0.15, 0.05)
        # 确保分数在合理范围内
        return max(0.05, min(0.25, base_score))
    
    def calculate_trust_score(self, username: str, risk_scores: Dict) -> Tuple[float, List[str]]:
        """计算总信任分数和负面影响因素"""
        # 获取用户的动态权重
        weights = self._get_user_weights(username)
        
        # 计算加权信任分数
        trust_score = 0.0
        negative_factors = []
        
        for factor_name in self.factors:
            if factor_name in risk_scores and factor_name in weights:
                factor_score = risk_scores[factor_name]
                weight = weights[factor_name]
                trust_score += weight * factor_score
                
                # 记录低于阈值的因素
                if factor_score < self.config.DEFAULT_TRUST_THRESHOLD:
                    negative_factors.append(factor_name)
        
        return trust_score, negative_factors
    
    def update_weights(self, username: str, negative_factors: List[str], 
                      mfa_failed: bool = False):
        """动态权重调整"""
        current_weights = self._get_user_weights(username)
        
        if mfa_failed:
            # MFA失败惩罚：提升负面因素权重，降低其他因素权重
            self._apply_mfa_failure_penalty(username, current_weights, negative_factors)
        else:
            # 正常权重调整
            self._apply_normal_weight_adjustment(username, current_weights, negative_factors)
    
    def _apply_normal_weight_adjustment(self, username: str, weights: Dict, 
                                      negative_factors: List[str]):
        """应用正常权重调整"""
        lambda_rate = self.config.LAMBDA_UPDATE_RATE
        w_min = self.config.W_MIN_RATIO / len(self.factors)
        
        total_reduction = 0.0
        new_weights = weights.copy()
        
        # 减少负面因素权重
        for factor in negative_factors:
            if factor in new_weights:
                old_weight = new_weights[factor]
                new_weight = (1 - lambda_rate) * old_weight + lambda_rate * w_min
                reduction = old_weight - new_weight
                total_reduction += reduction
                new_weights[factor] = new_weight
        
        # 将减少的权重重新分配给其他因素
        positive_factors = [f for f in self.factors if f not in negative_factors]
        if positive_factors and total_reduction > 0:
            weight_increase = total_reduction / len(positive_factors)
            for factor in positive_factors:
                if factor in new_weights:
                    new_weights[factor] += weight_increase
        
        # 应用权重边界约束
        new_weights = self._apply_weight_constraints(new_weights)
        
        # 保存更新的权重
        self._save_user_weights(username, new_weights)
    
    def _apply_mfa_failure_penalty(self, username: str, weights: Dict, 
                                 negative_factors: List[str]):
        """应用MFA失败惩罚"""
        w_min = self.config.W_MIN_RATIO / len(self.factors)
        new_weights = {}
        
        # 负面因素权重提升，其他因素降至最低
        for factor in self.factors:
            if factor in negative_factors:
                # 负面因素权重增加
                new_weights[factor] = min(
                    weights.get(factor, 1.0/len(self.factors)) * 1.5,
                    self.config.W_MAX_RATIO / len(self.factors)
                )
            else:
                # 其他因素降至最低
                new_weights[factor] = w_min
        
        # 应用权重边界约束
        new_weights = self._apply_weight_constraints(new_weights)
        
        # 保存更新的权重
        self._save_user_weights(username, new_weights)
    
    def make_authentication_decision(self, username: str, trust_score: float, 
                                   factors: Dict) -> Dict:
        """做出认证决策"""
        decision = {
            'allow': False,
            'require_mfa': False,
            'trust_score': trust_score,
            'threshold': self.config.DEFAULT_TRUST_THRESHOLD,
            'reason': '',
            'risk_level': 'high'
        }
        
        if trust_score >= self.config.DEFAULT_TRUST_THRESHOLD:
            decision['allow'] = True
            decision['risk_level'] = 'low'
            decision['reason'] = '信任分数满足阈值要求'
        else:
            decision['require_mfa'] = True
            decision['reason'] = f'信任分数 {trust_score:.3f} 低于阈值 {self.config.DEFAULT_TRUST_THRESHOLD}'
            
            if trust_score >= 0.5:
                decision['risk_level'] = 'medium'
            else:
                decision['risk_level'] = 'high'
        
        return decision
    
    # 辅助方法
    def _normalize_ip(self, ip: str) -> str:
        """标准化IP地址"""
        try:
            return str(ipaddress.ip_address(ip))
        except:
            return "unknown"
    
    def _generate_device_fingerprint(self, user_agent: str) -> str:
        """生成设备指纹"""
        if not user_agent:
            return "unknown"
        
        # 解析User-Agent
        parsed_ua = parse(user_agent)
        
        # 组合关键信息生成指纹
        fingerprint_data = f"{parsed_ua.browser.family}_{parsed_ua.browser.version_string}_{parsed_ua.os.family}_{parsed_ua.os.version_string}"
        
        # 生成哈希
        return hashlib.md5(fingerprint_data.encode()).hexdigest()[:16]
    
    def _get_geolocation(self, ip: str) -> str:
        """获取IP地理位置"""
        try:
            # 这里应该使用真实的GeoIP数据库
            # 示例返回格式
            return "China_Beijing"
        except:
            return "unknown"
    
    def _get_isp(self, ip: str) -> str:
        """获取ISP信息"""
        try:
            # 这里应该使用真实的ISP数据库
            return "China_Telecom"
        except:
            return "unknown"
    
    def _get_time_pattern(self) -> float:
        """获取当前时间模式（24小时制的小时数）"""
        return datetime.now().hour + datetime.now().minute / 60.0
    
    def _get_user_behavior_profile(self, username: str) -> Dict:
        """获取用户行为档案"""
        profile = UserBehaviorProfile.query.filter_by(username=username).first()
        if not profile:
            return {}
        
        try:
            return {
                'typical_ips': json.loads(profile.typical_ips or '[]'),
                'typical_devices': json.loads(profile.typical_devices or '[]'),
                'typical_locations': json.loads(profile.typical_locations or '[]'),
                'typical_login_times': json.loads(profile.typical_login_times or '[]')
            }
        except:
            return {}
    
    def _get_historical_factor_data(self, username: str, factor_name: str) -> Dict:
        """获取历史因素数据"""
        # 查询最近30天的认证记录
        since = datetime.utcnow() - timedelta(days=self.config.BEHAVIOR_ANALYSIS_WINDOW)
        
        attempts = AuthenticationAttempt.query.filter(
            AuthenticationAttempt.username == username,
            AuthenticationAttempt.timestamp >= since
        ).all()
        
        legitimate = []
        attacks = []
        
        for attempt in attempts:
            factor_value = getattr(attempt, factor_name, None)
            if factor_value:
                if attempt.success:
                    legitimate.append(factor_value)
                else:
                    attacks.append(factor_value)
        
        return {
            'legitimate': legitimate,
            'attacks': attacks
        }
    
    def _calculate_factor_probability(self, factor_value: str, historical_values: List[str]) -> float:
        """计算因素概率"""
        if not historical_values:
            return 0.01  # 小概率
        
        # 简单频率计算
        count = historical_values.count(factor_value)
        return (count + 1) / (len(historical_values) + 1)  # 拉普拉斯平滑
    
    def _calculate_attack_probability(self, factor_value: str, 
                                    attack_values: List[str], 
                                    legitimate_values: List[str]) -> float:
        """计算攻击概率"""
        attack_count = attack_values.count(factor_value) if attack_values else 0
        legitimate_count = legitimate_values.count(factor_value) if legitimate_values else 0
        
        total_count = attack_count + legitimate_count
        if total_count == 0:
            return 0.01  # 默认低攻击概率
        
        return attack_count / total_count
    
    def _get_user_weights(self, username: str) -> Dict:
        """获取用户的动态权重"""
        profile = UserBehaviorProfile.query.filter_by(username=username).first()
        
        if profile and profile.factor_weights:
            try:
                return json.loads(profile.factor_weights)
            except:
                pass
        
        # 返回默认权重
        return {factor: 1.0 / len(self.factors) for factor in self.factors}
    
    def _apply_weight_constraints(self, weights: Dict) -> Dict:
        """应用权重边界约束"""
        n = len(self.factors)
        w_min = self.config.W_MIN_RATIO / n
        w_max = self.config.W_MAX_RATIO / n
        
        # 应用边界
        constrained_weights = {}
        for factor in self.factors:
            weight = weights.get(factor, 1.0 / n)
            constrained_weights[factor] = max(w_min, min(w_max, weight))
        
        # 归一化确保权重和为1
        total_weight = sum(constrained_weights.values())
        if total_weight > 0:
            for factor in constrained_weights:
                constrained_weights[factor] /= total_weight
        
        return constrained_weights
    
    def _save_user_weights(self, username: str, weights: Dict):
        """保存用户权重"""
        profile = UserBehaviorProfile.query.filter_by(username=username).first()
        if not profile:
            profile = UserBehaviorProfile(username=username)
            db.session.add(profile)
        
        profile.factor_weights = json.dumps(weights)
        profile.updated_at = datetime.utcnow()
        
        try:
            db.session.commit()
        except Exception as e:
            logger.error(f"保存用户权重失败: {e}")
            db.session.rollback()

# 全局风险引擎实例
risk_engine = DUBARiskEngine()

# API路由
@app.route('/health', methods=['GET'])
def health_check():
    """健康检查接口"""
    return jsonify({
        'status': 'healthy',
        'service': 'duba-risk-engine',
        'timestamp': datetime.utcnow().isoformat()
    })

@app.route('/api/evaluate', methods=['POST'])
def evaluate_risk():
    """风险评估接口"""
    try:
        data = request.get_json()
        if not data or 'username' not in data:
            return jsonify({'error': '缺少用户名'}), 400
        
        username = data['username']
        
        # 收集因素数据
        factors = risk_engine.collect_factors(data)
        
        # 计算风险分数
        risk_scores = risk_engine.calculate_risk_scores(username, factors)
        
        # 计算总信任分数
        trust_score, negative_factors = risk_engine.calculate_trust_score(username, risk_scores)
        
        # 做出认证决策
        decision = risk_engine.make_authentication_decision(username, trust_score, factors)
        
        # 记录认证尝试
        attempt = AuthenticationAttempt(
            username=username,
            success=decision['allow'],
            risk_score=trust_score,
            ip_address=factors.get('ip_address'),
            device_fingerprint=factors.get('device_fingerprint'),
            geolocation=factors.get('geolocation'),
            isp=factors.get('isp'),
            login_time_pattern=factors.get('login_time_pattern'),
            mfa_required=decision['require_mfa']
        )
        db.session.add(attempt)
        
        # 更新权重
        risk_engine.update_weights(username, negative_factors)
        
        db.session.commit()
        
        return jsonify({
            'success': True,
            'decision': decision,
            'factors': factors,
            'risk_scores': risk_scores,
            'negative_factors': negative_factors
        })
        
    except Exception as e:
        logger.error(f"风险评估错误: {e}")
        db.session.rollback()
        return jsonify({'error': str(e)}), 500

@app.route('/api/mfa/result', methods=['POST'])
def mfa_result():
    """MFA结果反馈接口"""
    try:
        data = request.get_json()
        username = data.get('username')
        success = data.get('success', False)
        
        if not username:
            return jsonify({'error': '缺少用户名'}), 400
        
        # 更新最近的认证记录
        recent_attempt = AuthenticationAttempt.query.filter_by(
            username=username,
            mfa_required=True
        ).order_by(AuthenticationAttempt.timestamp.desc()).first()
        
        if recent_attempt:
            recent_attempt.mfa_success = success
            recent_attempt.success = success
            
            if not success:
                # MFA失败，应用惩罚
                # 需要重新获取负面因素列表
                factors = risk_engine.collect_factors(data)
                risk_scores = risk_engine.calculate_risk_scores(username, factors)
                _, negative_factors = risk_engine.calculate_trust_score(username, risk_scores)
                
                risk_engine.update_weights(username, negative_factors, mfa_failed=True)
        
        db.session.commit()
        
        return jsonify({
            'success': True,
            'message': 'MFA结果已记录'
        })
        
    except Exception as e:
        logger.error(f"MFA结果记录错误: {e}")
        db.session.rollback()
        return jsonify({'error': str(e)}), 500

@app.route('/api/user/<username>/profile', methods=['GET'])
def get_user_profile(username):
    """获取用户行为档案"""
    try:
        profile = UserBehaviorProfile.query.filter_by(username=username).first()
        if not profile:
            return jsonify({'error': '用户档案不存在'}), 404
        
        weights = json.loads(profile.factor_weights) if profile.factor_weights else {}
        
        return jsonify({
            'username': username,
            'factor_weights': weights,
            'updated_at': profile.updated_at.isoformat(),
            'typical_behaviors': {
                'ips': json.loads(profile.typical_ips or '[]'),
                'devices': json.loads(profile.typical_devices or '[]'),
                'locations': json.loads(profile.typical_locations or '[]'),
                'login_times': json.loads(profile.typical_login_times or '[]')
            }
        })
        
    except Exception as e:
        logger.error(f"获取用户档案错误: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/stats', methods=['GET'])
def get_stats():
    """获取系统统计信息"""
    try:
        total_users = UserProfile.query.count()
        total_attempts = AuthenticationAttempt.query.count()
        
        # 最近24小时的统计
        since_24h = datetime.utcnow() - timedelta(hours=24)
        recent_attempts = AuthenticationAttempt.query.filter(
            AuthenticationAttempt.timestamp >= since_24h
        ).count()
        
        recent_success = AuthenticationAttempt.query.filter(
            AuthenticationAttempt.timestamp >= since_24h,
            AuthenticationAttempt.success == True
        ).count()
        
        success_rate = (recent_success / recent_attempts * 100) if recent_attempts > 0 else 0
        
        return jsonify({
            'total_users': total_users,
            'total_attempts': total_attempts,
            'recent_24h_attempts': recent_attempts,
            'recent_24h_success_rate': round(success_rate, 2),
            'system_status': 'operational'
        })
        
    except Exception as e:
        logger.error(f"获取统计信息错误: {e}")
        return jsonify({'error': str(e)}), 500

@app.errorhandler(404)
def not_found(error):
    return jsonify({'error': '接口不存在'}), 404

@app.errorhandler(500)
def internal_error(error):
    return jsonify({'error': '内部服务器错误'}), 500

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
    
    app.run(host='0.0.0.0', port=int(os.environ.get('PORT', 8181)), debug=False) 