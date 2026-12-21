// ============================================================
//  SkinClassify — Interaksi Kamera & Analisis Kulit
// ============================================================
(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);

  const video = byId("cameraStream");
  if (!video) return; // Script hanya relevan di halaman beranda

  const canvas = byId("capturedCanvas");
  const cameraStage = byId("cameraStage");
  const cameraStatus = byId("cameraStatus");
  const cameraStatusTitle = byId("cameraStatusTitle");
  const cameraStatusText = byId("cameraStatusText");
  const retryCameraBtn = byId("retryCameraBtn");
  const cameraHint = byId("cameraHint");
  const cameraFlash = byId("cameraFlash");
  const liveBadge = byId("liveBadge");

  const captureBtn = byId("captureBtn");
  const captureBtnText = byId("captureBtnText");
  const analyzeBtn = byId("analyzeBtn");
  const analyzeBtnText = byId("analyzeBtnText");
  const newAnalysisBtn = byId("newAnalysisBtn");

  const resultPlaceholder = byId("resultPlaceholder");
  const resultSection = byId("resultSection");
  const skinType = byId("skinType");
  const skinDesc = byId("skinDesc");
  const confidenceBadge = byId("confidenceBadge");
  const confidenceValue = byId("confidenceValue");
  const confidenceBar = byId("confidenceBar");
  const rekomendasiList = byId("rekomendasiList");

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const SKIN_DESCRIPTIONS = {
    dry: "Kulit cenderung terasa kering dan mudah tertarik. Dibutuhkan hidrasi serta pelembap yang lebih kaya untuk menjaga skin barrier.",
    normal: "Kulit tampak seimbang, tidak terlalu berminyak maupun kering. Cukup pertahankan rutinitas perawatan dasar yang lembut.",
    oily: "Produksi minyak berlebih membuat kulit tampak mengilap dan lebih rentan terhadap jerawat. Pilih produk yang ringan dan non-komedogenik.",
    combination: "Area T-zone cenderung berminyak, sementara area lainnya terasa kering. Perawatan dapat disesuaikan per area kulit."
  };

  let stream = null;
  let capturedBlob = null;
  let isAnalyzing = false;

  // ---------- Header saat halaman digulir ----------
  const header = byId("siteHeader");
  const updateHeader = () => {
    if (header) header.classList.toggle("scrolled", window.scrollY > 12);
  };
  window.addEventListener("scroll", updateHeader, { passive: true });
  updateHeader();

  // ---------- Notifikasi toast ----------
  function showToast(message, type = "error") {
    const container = byId("toastContainer");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.setAttribute("role", "alert");

    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("class", "icon");
    icon.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", type === "success" ? "#i-check" : "#i-alert");
    icon.appendChild(use);

    const text = document.createElement("span");
    text.textContent = message;

    toast.append(icon, text);
    container.appendChild(toast);

    const removeToast = () => {
      if (!toast.isConnected) return;
      toast.classList.add("is-leaving");
      window.setTimeout(() => toast.remove(), 280);
    };

    window.setTimeout(removeToast, 4200);
  }

  // ---------- Status kamera ----------
  function setLive(isLive) {
    if (!liveBadge) return;
    liveBadge.classList.toggle("is-offline", !isLive);
    liveBadge.innerHTML = `<i></i>${isLive ? "Live" : "Offline"}`;
  }

  function setCameraStatus({ state = "loading", title, text, showRetry = false }) {
    cameraStage.classList.add("status-visible");
    cameraStatus.classList.remove("is-hidden", "is-error");
    if (state === "error") cameraStatus.classList.add("is-error");
    cameraStatusTitle.textContent = title;
    cameraStatusText.textContent = text;
    retryCameraBtn.classList.toggle("hidden", !showRetry);
  }

  function hideCameraStatus() {
    cameraStatus.classList.add("is-hidden");
    cameraStage.classList.remove("status-visible");
  }

  function handleCameraError(error) {
    const name = (error && error.name) || "";
    let title = "Kamera tidak dapat diakses";
    let text = "Pastikan situs diakses melalui localhost atau HTTPS, lalu tekan Coba Lagi.";

    if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
      title = "Akses kamera ditolak";
      text = "Izinkan akses kamera pada pengaturan browser, lalu tekan Coba Lagi.";
    } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      title = "Kamera tidak ditemukan";
      text = "Pastikan perangkat kamera terpasang dan tidak sedang dinonaktifkan.";
    } else if (name === "NotReadableError" || name === "TrackStartError") {
      title = "Kamera sedang digunakan";
      text = "Tutup aplikasi lain yang memakai kamera, lalu tekan Coba Lagi.";
    }

    setLive(false);
    captureBtn.disabled = true;
    setCameraStatus({ state: "error", title, text, showRetry: true });
    console.error("Akses kamera gagal:", error);
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      handleCameraError({ name: "NotSupportedError" });
      return;
    }

    setLive(false);
    captureBtn.disabled = true;
    setCameraStatus({
      state: "loading",
      title: "Menghubungkan kamera...",
      text: "Izinkan akses kamera untuk memulai pemindaian."
    });

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 960 }
        },
        audio: false
      });

      video.srcObject = stream;
      await video.play();

      setLive(true);
      hideCameraStatus();

      if (!capturedBlob && !isAnalyzing) {
        captureBtn.disabled = false;
      }
    } catch (error) {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
      }
      video.srcObject = null;
      handleCameraError(error);
    }
  }

  // ---------- Reset tampilan hasil ----------
  function resetResultView() {
    resultSection.classList.add("hidden");
    resultPlaceholder.classList.remove("hidden");
    confidenceBar.style.width = "0%";
    rekomendasiList.innerHTML = "";
  }

  // ---------- UI hasil jepretan ----------
  function updateCaptureUI(captured) {
    cameraStage.classList.toggle("is-captured", captured);

    if (captured) {
      canvas.classList.remove("hidden");
      captureBtnText.textContent = "Jepret Ulang";
      cameraHint.textContent = "Foto siap dianalisis";
    } else {
      canvas.classList.add("hidden");
      captureBtnText.textContent = "Jepret Foto";
      cameraHint.textContent = "Posisikan area kulit di dalam bingkai";
    }
  }

  // ---------- Ambil gambar dari kamera ----------
  captureBtn.addEventListener("click", () => {
    if (isAnalyzing) return;

    if (!stream || !video.videoWidth || !video.videoHeight) {
      showToast("Kamera belum siap. Tunggu sebentar lalu coba lagi.");
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      showToast("Browser tidak dapat memproses gambar dari kamera.");
      return;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Efek kilatan singkat saat menjepret
    cameraFlash.classList.remove("flash");
    void cameraFlash.offsetWidth;
    cameraFlash.classList.add("flash");

    capturedBlob = null;
    analyzeBtn.disabled = true;

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          showToast("Gagal mengambil gambar. Silakan coba lagi.");
          return;
        }
        capturedBlob = blob;
        resetResultView();
        updateCaptureUI(true);
        analyzeBtn.disabled = false;
      },
      "image/jpeg",
      0.92
    );
  });

  // ---------- Tampilkan hasil analisis ----------
  function formatConfidence(value) {
    return value.toFixed(2).replace(/\.?0+$/, "");
  }

  function renderResult(data) {
    const rawLabel = String(data.label || "").trim();
    const label = rawLabel || "Tidak diketahui";
    const key = rawLabel.toLowerCase();
    const confidence = Math.min(100, Math.max(0, Number(data.confidence) || 0));
    const confidenceText = formatConfidence(confidence);

    skinType.textContent = label;
    skinDesc.textContent =
      SKIN_DESCRIPTIONS[key] ||
      "Hasil klasifikasi berdasarkan analisis gambar kulit yang Anda unggah.";
    confidenceBadge.textContent = `${confidenceText}% keyakinan`;
    confidenceValue.textContent = `${confidenceText}%`;

    rekomendasiList.innerHTML = "";
    const recommendations = Array.isArray(data.recommendations) ? data.recommendations : [];

    if (recommendations.length === 0) {
      const emptyItem = document.createElement("li");
      emptyItem.textContent = "Belum ada rekomendasi perawatan untuk jenis kulit ini.";
      rekomendasiList.appendChild(emptyItem);
    } else {
      recommendations.forEach((recommendation) => {
        const item = document.createElement("li");
        item.textContent = String(recommendation);
        rekomendasiList.appendChild(item);
      });
    }

    resultPlaceholder.classList.add("hidden");
    resultSection.classList.remove("hidden");

    // Animasi meter keyakinan
    confidenceBar.style.width = "0%";
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        confidenceBar.style.width = `${confidence}%`;
      });
    });

    if (window.matchMedia("(max-width: 980px)").matches) {
      window.setTimeout(() => {
        resultSection.scrollIntoView({
          behavior: reduceMotion.matches ? "auto" : "smooth",
          block: "center"
        });
      }, 120);
    }
  }

  // ---------- Helper: ubah Blob menjadi elemen Image ----------
  function blobToImage(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Gagal membaca gambar hasil jepretan."));
      };
      img.src = url;
    });
  }

  // ---------- Analisis langsung di browser (ONNX Runtime Web) ----------
  analyzeBtn.addEventListener("click", async () => {
    if (isAnalyzing) return;

    if (!capturedBlob) {
      showToast("Silakan jepret foto terlebih dahulu.");
      return;
    }

    if (typeof window.predictImage !== "function") {
      showToast("Modul model (predict.js) belum termuat. Periksa urutan script di index.html.");
      return;
    }

    isAnalyzing = true;
    analyzeBtn.classList.add("is-loading");
    analyzeBtn.disabled = true;
    captureBtn.disabled = true;
    analyzeBtnText.textContent = "Menganalisis...";

    resultSection.classList.add("hidden");
    resultPlaceholder.classList.remove("hidden");

    try {
      const imgEl = await blobToImage(capturedBlob);
      const timestamp = new Date().toISOString().slice(11, 19).replace(/:/g, "");
      const filename = `skin-${timestamp}.jpg`;
      const data = await window.predictImage(imgEl, filename);

      if (!data || data.error) {
        throw new Error((data && data.error) || "Terjadi kesalahan saat analisis.");
      }

      renderResult(data);
    } catch (error) {
      console.error("Analisis gagal:", error);
      const message =
        (error && error.message) || "Terjadi kesalahan saat analisis. Silakan coba lagi.";
      showToast(message);
    } finally {
      isAnalyzing = false;
      analyzeBtn.classList.remove("is-loading");
      analyzeBtnText.textContent = "Analisis Kulit";
      analyzeBtn.disabled = !capturedBlob;
      captureBtn.disabled = !stream || !video.videoWidth;
    }
  });

  // ---------- Ambil gambar baru / reset ----------
  newAnalysisBtn.addEventListener("click", () => {
    if (isAnalyzing) return;

    capturedBlob = null;
    resetResultView();

    updateCaptureUI(false);

    analyzeBtn.disabled = true;
    analyzeBtn.classList.remove("is-loading");
    analyzeBtnText.textContent = "Analisis Kulit";
    captureBtn.disabled = !stream || !video.videoWidth;

    if (window.matchMedia("(max-width: 980px)").matches) {
      cameraStage.scrollIntoView({
        behavior: reduceMotion.matches ? "auto" : "smooth",
        block: "center"
      });
    }
  });

  // ---------- Coba akses kamera lagi ----------
  retryCameraBtn.addEventListener("click", startCamera);

  // ---------- Inisialisasi ----------
  startCamera();
})();