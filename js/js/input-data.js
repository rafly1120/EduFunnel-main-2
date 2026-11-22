(function () {
  const menu = document.querySelector(".menu");
  if (!menu) return;

  const inputMenu = document.createElement("button");
  inputMenu.type = "button";
  inputMenu.className = "menu-item";
  inputMenu.dataset.page = "input";
  inputMenu.dataset.role = "admin";
  inputMenu.classList.add("admin-only", "hidden");
  inputMenu.innerHTML = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14"/>
    </svg>
    <span>Kelola Data</span>
  `;
  menu.appendChild(inputMenu);

  function localDate() {
    const date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  }

  function showInputPage() {
    if (window.niskalaUserRole !== "admin") return;
    document.querySelectorAll(".menu-item").forEach(button => {
      button.classList.toggle("active", button === inputMenu);
    });

    const app = document.getElementById("app");

    app.innerHTML = `
      <section class="page-title">
        <p>KELOLA DATA</p>
        <h1>Input Data Harian</h1>
        <span>Masukkan jumlah calon mahasiswa untuk tanggal dan kanal tertentu.</span>
      </section>

      <section class="card input-card">
        <h2>Catat perjalanan calon mahasiswa</h2>
        <p class="label">
          Satu catatan untuk satu tanggal dan satu sumber informasi.
          Kalau catatannya sudah ada, menyimpan lagi akan memperbaruinya.
        </p>

        <form id="dailyInputForm" class="daily-input-form">
          <label>Tanggal
            <input id="inputDate" type="date" value="${localDate()}" required>
          </label>

          <label>Sumber informasi
            <select id="inputChannel" required>
              <option>Website</option>
              <option>Instagram</option>
              <option>Google Ads</option>
              <option>Twitter/X</option>
            </select>
          </label>

          <p id="inputHint" class="input-hint">
            Isi jumlah pada setiap tahap. Gunakan angka simulasi untuk demo.
          </p>

          <label>Tertarik / pengunjung
            <input name="pengunjung" type="number" min="0" step="1" required>
          </label>

          <label>Mendaftar
            <input name="daftar" type="number" min="0" step="1" required>
          </label>

          <label>Mengikuti tes
            <input name="test" type="number" min="0" step="1" required>
          </label>

          <label>Daftar ulang
            <input name="daftar_ulang" type="number" min="0" step="1" required>
          </label>

          <label>Menjadi mahasiswa
            <input name="berkuliah" type="number" min="0" step="1" required>
          </label>

          <p id="inputStatus" class="input-status" role="status"></p>
          <button class="auth-button" type="submit">Simpan Data</button>
        </form>

        <p class="label">
          Hanya Admin yang dapat menambah atau memperbarui data harian.
        </p>
      </section>
    `;

    const form = document.getElementById("dailyInputForm");
    const date = document.getElementById("inputDate");
    const channel = document.getElementById("inputChannel");
    const hint = document.getElementById("inputHint");
    const status = document.getElementById("inputStatus");
    const fields = [...form.querySelectorAll('input[type="number"]')];

    async function loadSavedData() {
      fields.forEach(field => field.value = "");
      hint.textContent = "Memeriksa data yang sudah tersimpan...";

      try {
        const client = createSupabaseClient();
        const { data, error } = await client
          .from("daily_channel_traffic")
          .select("pengunjung, daftar, test, daftar_ulang, berkuliah")
          .eq("date", date.value)
          .eq("channel", channel.value)
          .maybeSingle();

        if (error) throw error;

        if (data) {
          fields.forEach(field => {
            field.value = data[field.name];
          });
          hint.textContent =
            "Data sudah ada. Ubah angkanya lalu tekan Simpan Data.";
        } else {
          hint.textContent =
            "Belum ada data untuk tanggal dan kanal ini.";
        }
      } catch (error) {
        console.error("Gagal membaca data:", error);
        hint.textContent =
          "Tidak bisa membaca data. Pastikan aturan akses Supabase sudah dipasang.";
      }
    }

    date.addEventListener("change", loadSavedData);
    channel.addEventListener("change", loadSavedData);
    loadSavedData();

    form.addEventListener("submit", async event => {
      event.preventDefault();

      const numbers = fields.map(field => Number(field.value));

      if (!numbers.every((number, index) =>
        index === 0 || numbers[index - 1] >= number
      )) {
        status.textContent =
          "Jumlah harus makin kecil atau tetap. Contoh: 100 → 40 → 20 → 10 → 5.";
        status.dataset.state = "error";
        return;
      }

      const button = form.querySelector('button[type="submit"]');
      const payload = {
        date: date.value,
        channel: channel.value,
        pengunjung: numbers[0],
        daftar: numbers[1],
        test: numbers[2],
        daftar_ulang: numbers[3],
        berkuliah: numbers[4]
      };

      try {
        setButtonLoading(button, true, "Menyimpan...");

        if (window.niskalaUserRole !== "admin") {
          throw new Error("Akses ditolak. Hanya Admin yang dapat mengelola data.");
        }

        const client = createSupabaseClient();
        const { data: authData, error: authError } = await client.auth.getUser();

        if (authError || !authData.user) {
          throw new Error("Masuk ke akun Niskala terlebih dahulu.");
        }

        const { error } = await client
          .from("daily_channel_traffic")
          .upsert(payload, { onConflict: "date,channel" });

        if (error) throw error;

        // Muat ulang data dashboard dari Supabase.
        appData = await fetchSupabaseData();

        status.textContent = "Data berhasil disimpan ke Supabase.";
        status.dataset.state = "success";
        hint.textContent =
          "Data tersimpan. Buka Ringkasan untuk melihat angka terbaru.";
      } catch (error) {
        console.error("Gagal menyimpan data:", error);
        status.textContent = error.message || "Data gagal disimpan.";
        status.dataset.state = "error";
      } finally {
        setButtonLoading(button, false);
      }
    });
  }

  inputMenu.addEventListener("click", showInputPage);
  inputMenu.addEventListener("click", function () {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebarBackdrop").classList.remove("show");
});
})();
