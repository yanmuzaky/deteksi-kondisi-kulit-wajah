// Sesuaikan urutan ini dengan hasil print(model.names) tadi!
const LABELS = ["combination", "dry", "normal", "oily"];
const IMG_SIZE = 224; // Sesuaikan dengan imgsz saat export

const RECOMMENDATIONS = {
  dry: [
    "Gunakan pelembab yang kaya",
    "Hindari produk berbahan alkohol",
    "Gunakan gentle cleanser"
  ],
  normal: [
    "Gunakan pelembab ringan",
    "Pakai sunscreen setiap hari",
    "Gunakan pembersih lembut"
  ],
  oily: [
    "Gunakan oil-free moisturizer",
    "Gunakan toner non-alkohol",
    "Gunakan clay mask seminggu sekali"
  ],
  combination: [
    "Gunakan pelembab ringan di area berminyak",
    "Gunakan pelembab ekstra di area kering",
    "Gunakan pembersih wajah yang seimbang (pH-balanced)",
    "Hindari produk yang terlalu keras"
  ]
};

let session = null;

async function loadModel() {
  if (!session) {
    session = await ort.InferenceSession.create("/model/best.onnx", {
      executionProviders: ["wasm"]
    });
  }
  return session;
}

// Ubah gambar menjadi Float32Array [1, 3, IMG_SIZE, IMG_SIZE] dengan nilai 0..1
function imageToTensor(imgElement) {
  const canvas = document.createElement("canvas");
  canvas.width = IMG_SIZE;
  canvas.height = IMG_SIZE;
  const ctx = canvas.getContext("2d");

  // Center crop sederhana agar rasio tidak gepeng
  const side = Math.min(imgElement.naturalWidth, imgElement.naturalHeight);
  const sx = (imgElement.naturalWidth - side) / 2;
  const sy = (imgElement.naturalHeight - side) / 2;
  ctx.drawImage(imgElement, sx, sy, side, side, 0, 0, IMG_SIZE, IMG_SIZE);

  const { data } = ctx.getImageData(0, 0, IMG_SIZE, IMG_SIZE);
  const totalPixels = IMG_SIZE * IMG_SIZE;
  const floatData = new Float32Array(3 * totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    floatData[i] = data[i * 4] / 255.0;                       // R
    floatData[totalPixels + i] = data[i * 4 + 1] / 255.0;     // G
    floatData[2 * totalPixels + i] = data[i * 4 + 2] / 255.0; // B
  }

  return new ort.Tensor("float32", floatData, [1, 3, IMG_SIZE, IMG_SIZE]);
}

function saveHistory(entry) {
  const list = JSON.parse(localStorage.getItem("skin_history") || "[]");
  list.unshift(entry);
  localStorage.setItem("skin_history", JSON.stringify(list));
}

async function predictImage(imgElement, filename = "image.jpg") {
  const model = await loadModel();
  const inputTensor = imageToTensor(imgElement);

  const inputName = model.inputNames[0];
  const outputName = model.outputNames[0];
  const results = await model.run({ [inputName]: inputTensor });
  const probs = results[outputName].data;

  // Ambil indeks dengan probabilitas tertinggi
  let maxIdx = 0;
  for (let i = 1; i < probs.length; i++) {
    if (probs[i] > probs[maxIdx]) maxIdx = i;
  }

  const label = LABELS[maxIdx];
  const confidence = Number((probs[maxIdx] * 100).toFixed(2));
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 16).replace("T", " ");

  const result = {
    filename,
    label: label.charAt(0).toUpperCase() + label.slice(1),
    confidence,
    recommendations: RECOMMENDATIONS[label] || [],
    date: dateStr
  };

  saveHistory(result);
  return result;
}
