FROM docker.1ms.run/freeradius/freeradius-server:latest


# 安装Python3和必要的包
RUN apt-get update --allow-unauthenticated && \
    apt-get install -y --allow-unauthenticated python3 python3-pip && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

# 配置pip国内源
RUN pip config set global.index-url https://mirrors.aliyun.com/pypi/simple/ && \
    pip config set install.trusted-host mirrors.aliyun.com

# 创建数据目录
RUN mkdir -p /etc/freeradius/data

# 复制证书异常检测脚本
COPY check_cert_binding.py /etc/freeradius/check_cert_binding.py
COPY cert_abuse_1.py /etc/freeradius/cert_abuse_1.py
COPY cert_abuse_2.py /etc/freeradius/cert_abuse_2.py
COPY cert_abuse_3.py /etc/freeradius/cert_abuse_3.py

# 设置脚本执行权限
RUN chmod +x /etc/freeradius/*.py

# 设置数据目录权限
RUN chown -R freerad:freerad /etc/freeradius/data

# 暴露端口
EXPOSE 1812/udp 1813/udp

# 启动FreeRADIUS
CMD ["freeradius", "-f", "-X"] 