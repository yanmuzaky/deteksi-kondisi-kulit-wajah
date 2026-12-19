const fileInput = document.getElementById('fileInput');
const uploadForm = document.getElementById('uploadForm');
const analyzeBtn = document.getElementById('analyzeBtn');
const resultSection = document.getElementById('resultSection');
const newAnalysisBtn = document.getElementById('newAnalysisBtn');

// handle click area
uploadForm.addEventListener('click', () => fileInput.click());

// enable drag-drop upload
uploadForm.addEventListener('dragover', e => {
  e.preventDefault();
  uploadForm.classList.add('bg-[#f9f1e3]');
});
uploadForm.addEventListener('dragleave', () => uploadForm.classList.remove('bg-[#f9f1e3]'));
uploadForm.addEventListener('drop', e => {
  e.preventDefault();
  fileInput.files = e.dataTransfer.files;
  uploadForm.classList.remove('bg-[#f9f1e3]');
});

analyzeBtn.addEventListener('click', async () => {
  if (!fileInput.files.length) {
    alert("Pilih gambar terlebih dahulu.");
    return;
  }

  analyzeBtn.disabled = true;
  analyzeBtn.innerText = "Menganalisis...";

  const formData = new FormData();
  formData.append('file', fileInput.files[0]);

  const res = await fetch('/predict', { method: 'POST', body: formData });
  const data = await res.json();

  if (data.error) {
    alert(data.error);
    analyzeBtn.disabled = false;
    analyzeBtn.innerText = "Analisis Kulit";
    return;
  }

  document.getElementById('skinType').innerText = data.label;
  document.getElementById('confidenceBadge').innerText = `${data.confidence}% Akurasi`;

  const rekomList = document.getElementById('rekomendasiList');
  rekomList.innerHTML = '';
  data.recommendations.forEach(r => {
    const li = document.createElement('li');
    li.textContent = r;
    rekomList.appendChild(li);
  });

  resultSection.classList.remove('hidden');
  analyzeBtn.disabled = false;
  analyzeBtn.innerText = "Analisis Kulit";
});

// reset for new analysis
newAnalysisBtn.addEventListener('click', () => {
  fileInput.value = '';
  resultSection.classList.add('hidden');
});
