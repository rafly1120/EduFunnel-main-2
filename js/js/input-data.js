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

        <section class="csv-import-card">
          <h2>Impor data CSV</h2>
          <p class="label">Kolom: date, channel, pengunjung, daftar, test, daftar_ulang, berkuliah.</p>
          <label for="csvFile">Pilih file CSV</label>
          <input id="csvFile" type="file" accept=".csv,text/csv">
          <p id="csvStatus" class="input-status" role="status" aria-live="polite"></p>
          <button id="csvUploadButton" class="auth-button" type="button">Unggah CSV</button>
        </section>

        <p class="label">
          Hanya Admin yang dapat menambah atau memperbarui data harian.
        </p>
      </section>
    `;
    if (typeof animatePageTransition === "function") animatePageTransition();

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

    const csvFile = document.getElementById("csvFile");
    const csvStatus = document.getElementById("csvStatus");
    const csvButton = document.getElementById("csvUploadButton");
    csvButton.addEventListener("click", () => {
      if (window.niskalaUserRole !== "admin") {
        csvStatus.textContent = "Hanya Admin yang dapat mengimpor data.";
        csvStatus.dataset.state = "error";
        return;
      }
      if (!csvFile.files.length) {
        csvStatus.textContent = "Pilih file CSV terlebih dahulu.";
        csvStatus.dataset.state = "error";
        return;
      }
      if (!window.Papa) {
        csvStatus.textContent = "Parser CSV belum termuat. Muat ulang halaman.";
        csvStatus.dataset.state = "error";
        return;
      }

      csvButton.disabled = true;
      csvStatus.textContent = "Membaca file CSV...";
      Papa.parse(csvFile.files[0], {
        header: true,
        skipEmptyLines: true,
        transformHeader: header => header.trim(),
        complete: async result => {
          try {
            if (result.errors.length) throw new Error("Format CSV tidak valid.");
            const columns = ["date", "channel", "pengunjung", "daftar", "test", "daftar_ulang", "berkuliah"];
            const missing = columns.filter(column => !(column in (result.data[0] || {})));
            if (missing.length) throw new Error("Kolom tidak ditemukan: " + missing.join(", "));

            const rows = result.data.map((row, index) => {
              const item = {
                date: String(row.date || "").trim(), channel: String(row.channel || "").trim(),
                pengunjung: Number(row.pengunjung), daftar: Number(row.daftar), test: Number(row.test),
                daftar_ulang: Number(row.daftar_ulang), berkuliah: Number(row.berkuliah)
              };
              const rawCounts = [row.pengunjung, row.daftar, row.test, row.daftar_ulang, row.berkuliah];
              const values = [item.pengunjung, item.daftar, item.test, item.daftar_ulang, item.berkuliah];
              const parsedDate = new Date(item.date + "T00:00:00Z");
              if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) ||
                  Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== item.date ||
                  !item.channel || rawCounts.some(value => String(value || "").trim() === "") ||
                  values.some(value => !Number.isInteger(value) || value < 0) ||
                  !values.every((value, i) => i === 0 || values[i - 1] >= value)) {
                throw new Error("Periksa tanggal, kanal, atau jumlah pada baris " + (index + 2) + ".");
              }
              return item;
            });
            if (!rows.length) throw new Error("CSV tidak berisi data.");
            const rowKeys = rows.map(row => row.date + "|" + row.channel);
            if (new Set(rowKeys).size !== rowKeys.length) {
              throw new Error("Ada tanggal dan kanal yang duplikat di CSV. Gabungkan menjadi satu baris.");
            }

            const client = createSupabaseClient();
            const { data: authData, error: authError } = await client.auth.getUser();
            if (authError || !authData.user) throw new Error("Masuk ke akun Niskala terlebih dahulu.");
            csvStatus.textContent = "Mengunggah " + rows.length + " baris...";
            const { error } = await client.from("daily_channel_traffic")
              .upsert(rows, { onConflict: "date,channel" });
            if (error) throw error;

            appData = await fetchSupabaseData();
            csvStatus.textContent = rows.length + " baris berhasil diimpor.";
            csvStatus.dataset.state = "success";
          } catch (error) {
            console.error("Impor CSV gagal:", error);
            csvStatus.textContent = error.message || "CSV gagal diimpor.";
            csvStatus.dataset.state = "error";
          } finally {
            csvButton.disabled = false;
          }
        },
        error: () => {
          csvStatus.textContent = "File CSV gagal dibaca.";
          csvStatus.dataset.state = "error";
          csvButton.disabled = false;
        }
      });
    });
  }

  inputMenu.addEventListener("click", showInputPage);
  inputMenu.addEventListener("click", function () {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebarBackdrop").classList.remove("show");
});
})();
