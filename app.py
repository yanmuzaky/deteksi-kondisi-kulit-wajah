from flask import Flask, render_template, request, jsonify
from datetime import datetime
from werkzeug.utils import secure_filename
import sqlite3
import os
from ultralytics import YOLO

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(__name__)
app.config['UPLOAD_FOLDER'] = '/tmp/uploads'
# Lokasi model
MODEL_PATH = os.path.join(BASE_DIR, 'model', 'best.pt')
# Database sementara Vercel
DB_PATH = '/tmp/history.db'

# Load model
model = YOLO(MODEL_PATH)

os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# ==========================
#  FUNGSI DATABASE
# ==========================

def init_db():
    """Buat tabel history jika belum ada"""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("""
        CREATE TABLE IF NOT EXISTS history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            filename TEXT,
            label TEXT,
            confidence REAL,
            date TEXT
        )
    """)
    conn.commit()
    conn.close()


def insert_history(filename, label, confidence):
    """Simpan riwayat prediksi ke database"""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("""
        INSERT INTO history (filename, label, confidence, date)
        VALUES (?, ?, ?, ?)
    """, (
        filename,
        label,
        confidence,
        datetime.now().strftime("%Y-%m-%d %H:%M")
    ))
    conn.commit()
    conn.close()


def get_history():
    """Ambil semua data history"""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("SELECT * FROM history ORDER BY id DESC")
    data = c.fetchall()
    conn.close()
    return data


# Inisialisasi DB
init_db()

# ==========================
#  ROUTE FLASK
# ==========================

@app.route('/')
def index():
    return render_template('index.html')


@app.route('/predict', methods=['POST'])
def predict():
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'})

    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No selected file'})

    # Simpan file
    os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
    filename = secure_filename(file.filename)

    filepath = os.path.join(
        app.config['UPLOAD_FOLDER'],
        filename
    )

    file.save(filepath)

    # Prediksi model YOLO
    results = model(
        filepath,
        device="cpu",
        verbose=False
    )[0]

    raw_label = results.names[int(results.probs.top1)]
    label = raw_label.lower()               # normalisasi
    confidence = round(float(results.probs.top1conf) * 100, 2)

    # ==========================
    #  REKOMENDASI (UPDATED)
    # ==========================
    recommendations = {
        "dry": [
            "Gunakan pelembab yang kaya",
            "Hindari produk berbahan alkohol",
            "Gunakan gentle cleanser"
        ],
        "normal": [
            "Gunakan pelembab ringan",
            "Pakai sunscreen setiap hari",
            "Gunakan pembersih lembut"
        ],
        "oily": [
            "Gunakan oil-free moisturizer",
            "Gunakan toner non-alkohol",
            "Gunakan clay mask seminggu sekali"
        ],
        "combination": [
            "Gunakan pelembab ringan di area berminyak",
            "Gunakan pelembab ekstra di area kering",
            "Gunakan pembersih wajah yang seimbang (pH-balanced)",
            "Hindari produk yang terlalu keras"
        ]
    }

    rekom = recommendations.get(label, [])

    # Simpan ke database
    insert_history(
        file.filename,
        label.capitalize(),
        confidence
    )

    # Response ke frontend
    result = {
        "filename": file.filename,
        "label": label.capitalize(),
        "confidence": confidence,
        "recommendations": rekom
    }

    return jsonify(result)


@app.route('/history')
def history():
    data = get_history()
    return render_template('history.html', data=data)


if __name__ == "__main__":
    app.run(debug=True)
