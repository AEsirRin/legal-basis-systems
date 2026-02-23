2. Tạo môi trường ảo
python -m venv .venv
.venv\Scripts\activate

3. Cập nhận các thư viện cần thiết
cd server
pip install -r requirements.txt

4. Chạy app
web: npm run dev
server: uvicorn main:app --port 8081