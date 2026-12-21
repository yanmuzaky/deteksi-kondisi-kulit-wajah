from ultralytics import YOLO

# Muat model milikmu
model = YOLO("model/best.pt")

# WAJIB catat urutan label ini untuk dipakai di JavaScript!
print("Urutan label model:", model.names)

# Export ke ONNX yang ramah browser (onnxruntime-web)
model.export(
    format="onnx",
    imgsz=224,        # Ganti jika saat training kamu memakai ukuran lain (mis. 128/256)
    simplify=True,
    opset=12          # Opset 12 paling stabil untuk onnxruntime-web
)
