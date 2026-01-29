# Docker Setup

## Cách sử dụng Docker

### 1. Build Docker Image

```bash
docker build -t send-notification-server .
```

### 2. Run với Docker

```bash
docker run -d \
  --name notification-server \
  -p 3000:3000 \
  -v $(pwd)/serviceAccountKey.json:/app/serviceAccountKey.json:ro \
  send-notification-server
```

### 3. Run với Docker Compose (Khuyến nghị)

```bash
# Khởi động service
docker-compose up -d

# Xem logs
docker-compose logs -f

# Dừng service
docker-compose down
```

## Truy cập Server

- **Local**: http://localhost:3000
- **Network**: http://[YOUR_LOCAL_IP]:3000

## Các lệnh hữu ích

```bash
# Xem logs
docker logs -f notification-server

# Xem container đang chạy
docker ps

# Dừng container
docker stop notification-server

# Xóa container
docker rm notification-server

# Rebuild image
docker-compose build --no-cache

# Restart service
docker-compose restart
```

## Lưu ý

- Đảm bảo file `serviceAccountKey.json` tồn tại trước khi chạy
- Container sẽ tự động restart khi có lỗi
- Port 3000 sẽ được expose ra ngoài để các thiết bị khác trong mạng có thể truy cập
