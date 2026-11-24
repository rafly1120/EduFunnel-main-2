let appData = null;
let monthlyChart = null;

let currentPage = "overview";
let currentChannel = "all";
let currentDateRange = "7";
let currentSearch = "";
let sourceChart = null;
let overviewStageChart = null;
let supabaseClient = null;
let supabaseDataClient = null;
let activeDataSource = "none";
let dailyAggregationCache = null;
let currentUserProfile = null;

const SUPABASE_URL = "https://abqxbcjyjkzxaunrjjry.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Qwex3JcTIts4aLkgI8FO6g_YNWw_RYf";


const CHANNEL_TRAFFIC_KEYS = {
  "Google Ads": "google_ads",
  Instagram: "instagram",
  "Twitter/X": "twitter_x",
  Website: "website"
};

/* ================= ELEMENTS ================= */
const registerPage = document.getElementById("registerPage");
const landingPage = document.getElementById("landingPage");
const loginPage = document.getElementById("loginPage");
const dashboardPage = document.getElementById("dashboardPage");
const app = document.getElementById("app");

const registerForm = document.getElementById("registerForm");
const loginForm = document.getElementById("loginForm");

const goToLogin = document.getElementById("goToLogin");
const goToRegister = document.getElementById("goToRegister");
const logoutButton = document.getElementById("logoutButton");

const channelFilter = document.getElementById("channelFilter");
const dateFilter = document.getElementById("dateFilter");
const searchInput = document.getElementById("searchInput");

/* ================= PAGE SWITCHING ================= */
function showLandingPage() {
  landingPage.classList.remove("hidden");
  registerPage.classList.add("hidden");
  loginPage.classList.add("hidden");
  dashboardPage.classList.add("hidden");
}

function showRegisterPage() {
  landingPage.classList.add("hidden");
  registerPage.classList.remove("hidden");
  loginPage.classList.add("hidden");
  dashboardPage.classList.add("hidden");
}

function showLoginPage() {
  landingPage.classList.add("hidden");
  registerPage.classList.add("hidden");
  loginPage.classList.remove("hidden");
  dashboardPage.classList.add("hidden");
}

async function loadNiskalaProfile(user) {
  const fallback = { user_id: user.id, full_name: user.user_metadata?.full_name || user.email || "Pengguna", email: user.email || "", role: "staff" };
  try {
    const { data, error } = await createSupabaseClient().from("user_profiles")
      .select("user_id, full_name, email, role, created_at").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    currentUserProfile = data || fallback;
  } catch (error) {
    console.warn("Profil Niskala belum siap; akun dibatasi sebagai Staf.", error);
    currentUserProfile = fallback;
  }
  const isAdmin = currentUserProfile.role === "admin";
  window.niskalaUserRole = isAdmin ? "admin" : "staff";
  document.querySelectorAll("[data-role='admin']").forEach(item => item.classList.toggle("hidden", !isAdmin));
  const badge = document.getElementById("userRoleBadge");
  if (badge) badge.textContent = isAdmin ? "Admin" : "Staf";
  const greeting = document.querySelector(".greeting");
  if (greeting) greeting.textContent = `Halo, ${currentUserProfile.full_name || "tim penerimaan"}`;
}

async function showDashboardPage() {
  const user = await getCurrentSupabaseUser();
  if (user) await loadNiskalaProfile(user);
  else { currentUserProfile = null; window.niskalaUserRole = "staff"; }
  landingPage.classList.add("hidden");
  registerPage.classList.add("hidden");
  loginPage.classList.add("hidden");
  dashboardPage.classList.remove("hidden");

  fetchEduFunnelData();
}

function createSupabaseClient() {
  if (!window.supabase || !window.supabase.createClient) {
    throw new Error("Supabase client belum dimuat.");
  }

  if (!supabaseClient) {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: {
        fetch: function (url, options = {}) {
          return fetch(url, {
            ...options,
            cache: "no-store"
          });
        }
      }
    });
  }

  return supabaseClient;
}

function createSupabaseDataClient() {
  if (!window.supabase || !window.supabase.createClient) {
    throw new Error("Supabase client belum dimuat.");
  }

  if (!supabaseDataClient) {
    supabaseDataClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "edufunnel-anon-data-client"
      },
      global: {
        fetch: function (url, options = {}) {
          return fetch(url, {
            ...options,
            cache: "no-store"
          });
        }
      }
    });
  }

  return supabaseDataClient;
}

function setButtonLoading(button, isLoading, loadingText) {
  if (!button) return;

  if (isLoading) {
    button.dataset.defaultText = button.textContent;
    button.textContent = loadingText;
    button.disabled = true;
    return;
  }

  button.textContent = button.dataset.defaultText || button.textContent;
  button.disabled = false;
}

async function getCurrentSupabaseUser() {
  const client = createSupabaseClient();
  const { data, error } = await client.auth.getUser();

  if (error) return null;

  return data.user || null;
}

/* ================= AUTH ================= */
goToLogin.addEventListener("click", showLoginPage);
goToRegister.addEventListener("click", showRegisterPage);
document.querySelectorAll("[data-open-login]").forEach(function (button) {
  button.addEventListener("click", showLoginPage);
});

document.querySelectorAll("[data-open-register]").forEach(function (button) {
  button.addEventListener("click", showRegisterPage);
});

registerForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const name = document.getElementById("registerName").value.trim();
  const email = document.getElementById("registerEmail").value.trim();
  const password = document.getElementById("registerPassword").value;
  const confirmPassword = document.getElementById("confirmPassword").value;
  const submitButton = registerForm.querySelector("button[type='submit']");

  if (password !== confirmPassword) {
    alert("Kata sandi dan konfirmasi kata sandi tidak sama.");
    return;
  }

  try {
    setButtonLoading(submitButton, true, "Membuat akun...");

    const client = createSupabaseClient();
    const { data, error } = await client.auth.signUp({
      email: email,
      password: password,
      options: {
        data: {
          full_name: name
        }
      }
    });

    if (error) throw error;

    registerForm.reset();

    if (data.session) {
      await showDashboardPage();
      showToast("Akun berhasil dibuat", "Selamat datang di Niskala.");
      return;
    }

    alert("Akun berhasil dibuat. Jika diminta verifikasi email, cek kotak masuk Anda sebelum masuk.");
    showToast("Akun berhasil dibuat", "Silakan verifikasi email, lalu masuk.");
    showLoginPage();
  } catch (error) {
    console.error("Gagal membuat akun Supabase:", error);
    alert(error.message || "Akun gagal dibuat. Silakan coba lagi.");
  } finally {
    setButtonLoading(submitButton, false);
  }
});

loginForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;
  const submitButton = loginForm.querySelector("button[type='submit']");

  try {
    setButtonLoading(submitButton, true, "Sedang masuk...");

    const client = createSupabaseClient();
    const { error } = await client.auth.signInWithPassword({
      email: email,
      password: password
    });

    if (error) throw error;

    loginForm.reset();
    await showDashboardPage();
    showToast("Login berhasil", "Selamat datang kembali di Niskala.");
  } catch (error) {
    console.error("Gagal login Supabase:", error);
    alert("Email atau kata sandi salah, atau akun belum diverifikasi.");
  } finally {
    setButtonLoading(submitButton, false);
  }
});

logoutButton.addEventListener("click", async function () {
  try {
    const client = createSupabaseClient();
    await client.auth.signOut();
  } catch (error) {
    console.error("Gagal logout Supabase:", error);
  }

  showLoginPage();
  currentUserProfile = null;
  window.niskalaUserRole = "staff";
});

/* ================= FETCH DATA ================= */
function getLocalEduFunnelData() {
  if (!window.eduFunnelData) return null;

  return JSON.parse(JSON.stringify(window.eduFunnelData));
}

function validateEduFunnelData(data) {
  return data && Array.isArray(data.sources);
}

function mapSupabaseData(summaryRow, sourcesRows, trafficRows, dailyRows) {
  const safeSummaryRow = summaryRow && typeof summaryRow === "object"
    ? summaryRow
    : {};
  let safeSourcesRows = Array.isArray(sourcesRows) ? sourcesRows : [];
  const safeTrafficRows = Array.isArray(trafficRows) ? trafficRows : [];
  const safeDailyRows = Array.isArray(dailyRows) ? dailyRows : [];

  if (!summaryRow) {
    console.warn("Supabase: summary_metrics kosong. Menggunakan nilai summary default 0.");
  }

  if (safeSourcesRows.length === 0) {
    console.warn(
      "Supabase: funnel_sources kosong. Menggunakan kerangka channel agar data harian tetap dapat dirender."
    );

    safeSourcesRows = Object.keys(CHANNEL_TRAFFIC_KEYS).map(function (channelName, index) {
      return {
        name: channelName,
        pengunjung: 0,
        daftar: 0,
        test: 0,
        daftar_ulang: 0,
        berkuliah: 0,
        conversion_rate: 0,
        drop_off: 100,
        progression_rates: {},
        attrition_rates: {},
        ranking: index + 1,
        status: "No Data"
      };
    });
  }

  if (safeTrafficRows.length === 0) {
    console.warn("Supabase: monthly_channel_traffic kosong.");
  }

  if (safeDailyRows.length === 0) {
    console.warn("Supabase: daily_channel_traffic kosong.");
  }

  const requiredDailyFields = [
    "date",
    "channel",
    "pengunjung",
    "daftar",
    "test",
    "daftar_ulang",
    "berkuliah"
  ];

  safeDailyRows.forEach(function (row, index) {
    const missingFields = requiredDailyFields.filter(function (field) {
      return !Object.prototype.hasOwnProperty.call(row, field);
    });

    if (missingFields.length > 0) {
      console.warn(
        `Supabase: daily_channel_traffic baris ${index + 1} tidak memiliki kolom: ${missingFields.join(", ")}. Nilai yang hilang memakai default.`
      );
    }
  });

  const summary = {
    total_pengunjung: Number(safeSummaryRow.total_pengunjung || 0),
    total_daftar: Number(safeSummaryRow.total_daftar || 0),
    total_test: Number(safeSummaryRow.total_test || 0),
    total_daftar_ulang: Number(safeSummaryRow.total_daftar_ulang || 0),
    total_berkuliah: Number(safeSummaryRow.total_berkuliah || 0)
  };

  const conversionRate = Number(formatConversionRate(
    calculateConversionRate(summary.total_pengunjung, summary.total_berkuliah)
  ));

  return {
    metadata: {
      project_name: safeSummaryRow.project_name || "EduFunnel",
      period: safeSummaryRow.period || "2025",
      generated_by: safeSummaryRow.generated_by || "Supabase"
    },
    summary: summary,
    metric_cards: [
      {
        title: "Total Pengunjung",
        value: summary.total_pengunjung
      },
      {
        title: "Total Berkuliah",
        value: summary.total_berkuliah
      },
      {
        title: "Conversion Rate",
        value: conversionRate
      }
    ],
    funnel_stages: safeSummaryRow.funnel_stages || [
      "Pengunjung",
      "Daftar",
      "Test",
      "Daftar Ulang",
      "Berkuliah"
    ],
    funnel_data: safeSummaryRow.funnel_data || [
      summary.total_pengunjung,
      summary.total_daftar,
      summary.total_test,
      summary.total_daftar_ulang,
      summary.total_berkuliah
    ],
    sources: safeSourcesRows.map(function (source, index) {
      const visitors = Number(source.pengunjung || 0);
      const enrolled = Number(source.berkuliah || 0);
      const sourceConversionRate = calculateConversionRate(visitors, enrolled);

      return {
        name: source.name || `Channel ${index + 1}`,
        pengunjung: visitors,
        daftar: Number(source.daftar || 0),
        test: Number(source.test || 0),
        daftar_ulang: Number(source.daftar_ulang || 0),
        berkuliah: enrolled,
        conversion_rate: Number(formatConversionRate(sourceConversionRate)),
        drop_off: visitors > 0
          ? Number(formatConversionRate(100 - sourceConversionRate))
          : 0,
        progression_rates: source.progression_rates || {},
        attrition_rates: source.attrition_rates || {},
        ranking: Number(source.ranking || index + 1),
        status: source.status || "No Data"
      };
    }),
    monthly_channel_traffic: safeTrafficRows.map(function (item) {
      return {
        ...item,
        month_order: Number(item.month_order || 0),
        month: item.month || "",
        google_ads: Number(item.google_ads || 0),
        instagram: Number(item.instagram || 0),
        twitter_x: Number(item.twitter_x || 0),
        website: Number(item.website || 0),
        daftar: Number(item.daftar || 0),
        test: Number(item.test || 0),
        daftar_ulang: Number(item.daftar_ulang || 0),
        berkuliah: Number(item.berkuliah || 0)
      };
    }),
    daily_channel_traffic: safeDailyRows.map(function (item) {
      return {
        date: item.date || "",
        channel: item.channel || "Unknown",
        pengunjung: Number(item.pengunjung || 0),
        daftar: Number(item.daftar || 0),
        test: Number(item.test || 0),
        daftar_ulang: Number(item.daftar_ulang || 0),
        berkuliah: Number(item.berkuliah || 0)
      };
    })
  };
}

async function fetchSupabaseData() {
  const client = createSupabaseDataClient();

  async function fetchSummaryMetrics() {
    let result = await client
      .from("summary_metrics")
      .select("*")
      .eq("period", "2025")
      .maybeSingle();

    if (result.error) {
      console.warn(
        "Supabase: summary_metrics dengan filter period gagal. Mencoba ulang tanpa filter.",
        result.error
      );

      result = await client
        .from("summary_metrics")
        .select("*")
        .limit(1)
        .maybeSingle();
    }

    return result;
  }

  async function fetchFunnelSources() {
    let result = await client
      .from("funnel_sources")
      .select("*")
      .eq("period", "2025")
      .order("id", { ascending: true });

    if (result.error) {
      console.warn(
        "Supabase: funnel_sources dengan filter period gagal. Mencoba ulang tanpa filter.",
        result.error
      );

      result = await client
        .from("funnel_sources")
        .select("*");
    }

    if (Array.isArray(result.data)) {
      result.data.sort(function (sourceA, sourceB) {
        return Number(sourceA.id || 0) - Number(sourceB.id || 0);
      });
    }

    return result;
  }

  async function fetchMonthlyTraffic() {
    let result = await client
      .from("monthly_channel_traffic")
      .select("*")
      .eq("period", "2025")
      .order("month_order", { ascending: true });

    if (result.error) {
      console.warn(
        "Supabase: monthly_channel_traffic dengan filter period gagal. Mencoba ulang tanpa filter.",
        result.error
      );

      result = await client
        .from("monthly_channel_traffic")
        .select("*");
    }

    if (Array.isArray(result.data)) {
      result.data.sort(function (monthA, monthB) {
        return Number(monthA.month_order || 0) - Number(monthB.month_order || 0);
      });
    }

    return result;
  }

  async function fetchDailyTraffic() {
    return client
      .from("daily_channel_traffic")
      .select("*");
  }

  const [summaryResult, sourcesResult, trafficResult, dailyResult] = await Promise.all([
    fetchSummaryMetrics(),
    fetchFunnelSources(),
    fetchMonthlyTraffic(),
    fetchDailyTraffic()
  ]);

  const queryResults = [
    { name: "summary_metrics", result: summaryResult },
    { name: "funnel_sources", result: sourcesResult },
    { name: "monthly_channel_traffic", result: trafficResult },
    { name: "daily_channel_traffic", result: dailyResult }
  ];

  queryResults.forEach(function (query) {
    if (query.result.error) {
      console.warn(
        `Supabase: ${query.name} tidak dapat dibaca. Dasbor tetap memakai tabel Supabase lain yang tersedia.`,
        query.result.error
      );
    }
  });

  const successfulQueries = queryResults.filter(function (query) {
    return !query.result.error;
  });

  if (successfulQueries.length === 0) {
    throw new Error("Semua query tabel Supabase gagal.");
  }

  const dailyRows = dailyResult.error || !Array.isArray(dailyResult.data)
    ? []
    : dailyResult.data;

  console.log("RAW daily_channel_traffic:", dailyRows);

  const mappedData = mapSupabaseData(
    summaryResult.error ? null : summaryResult.data,
    sourcesResult.error ? [] : sourcesResult.data,
    trafficResult.error ? [] : trafficResult.data,
    dailyRows
  );

  if (!dailyResult.error) {
    activeDataSource = "SUPABASE";
  }

  console.log("DATA SUPABASE", mappedData);

  return mappedData;
}

async function fetchJsonFallbackData() {
  if (window.location.protocol !== "file:") {
    const response = await fetch("data_funnel.json");

    if (response.ok) {
      return response.json();
    }
  }

  const localData = getLocalEduFunnelData();

  if (validateEduFunnelData(localData)) {
    return localData;
  }

  throw new Error("Fallback data_funnel tidak tersedia.");
}

async function fetchEduFunnelData() {
  try {
    app.innerHTML = `
      <section class="loading-state">
        <div class="spinner"></div>
        <h2>Memuat data...</h2>
        <p>Sedang mengambil data dasbor dari Supabase.</p>
      </section>
    `;

    appData = await fetchSupabaseData();
    activeDataSource = "SUPABASE";
    console.info("EduFunnel data source: SUPABASE");

  } catch (error) {
    activeDataSource = "supabase-error";
    console.error(
      "SUPABASE FETCH FAILED: dashboard tidak menerima data terbaru dari Supabase.",
      error
    );
    console.warn(
      "EduFunnel akan mencoba data_funnel.json sebagai fallback. Data fallback mungkin tidak sama dengan database."
    );

    try {
      app.innerHTML = `
        <section class="loading-state">
          <div class="spinner"></div>
          <h2>Memuat data...</h2>
          <p>Supabase belum tersedia. Menggunakan data cadangan lokal (data_funnel.json).</p>
        </section>
      `;

      const fallbackData = await fetchJsonFallbackData();

      if (!validateEduFunnelData(fallbackData)) {
        throw new Error("Format fallback data_funnel tidak valid.");
      }

      appData = fallbackData;
      activeDataSource = "json-fallback";
      console.warn("EduFunnel data source: JSON FALLBACK", fallbackData);
    } catch (fallbackError) {
      console.error("Gagal mengambil fallback data:", fallbackError);
      app.innerHTML = '<section class="empty-state"><h2>Data gagal dimuat</h2><p>Supabase dan data cadangan lokal belum tersedia.</p></section>';
      return;
    }
  }
  setupNavigation();
  setupFilters();
  renderPage("overview");
}

/* ================= NAVIGATION ================= */
function setupNavigation() {
  document.querySelectorAll("#sidebar .menu-item[data-page]").forEach(function (item) {
    item.onclick = function () {
      const page = item.dataset.page;
      if ((page === "input" || page === "users") && window.niskalaUserRole !== "admin") return;
      if (currentPage !== page) renderPage(page);
    };
  });
}

function setActiveMenu(page) {
  document.querySelectorAll("#sidebar .menu-item[data-page]").forEach(function (item) {
    const active = item.dataset.page === page;
    item.classList.toggle("active", active);
    if (active) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
}

/* ================= FILTER ================= */
function setupFilters() {
  if (channelFilter) {
    channelFilter.onchange = function () {
      currentChannel = channelFilter.value;
      renderPage(currentPage);
    };
  }

  if (dateFilter) {
    dateFilter.onchange = function () {
      currentDateRange = dateFilter.value;
      renderPage(currentPage);
    };
  }

  if (searchInput) {
    let searchTimer = null;

    searchInput.oninput = function () {
      clearTimeout(searchTimer);

      searchTimer = setTimeout(function () {
        currentSearch = searchInput.value.trim().toLowerCase();
        renderPage(currentPage);
      }, 250);
    };
  }
}

/* ================= DATE RANGE DATA ================= */
function getMonthlyChannelTraffic() {
  return appData.monthly_channel_traffic || [
    { month: "Jan", google_ads: 19, instagram: 18, twitter_x: 23, website: 18 },
    { month: "Feb", google_ads: 25, instagram: 22, twitter_x: 23, website: 20 },
    { month: "Mar", google_ads: 14, instagram: 16, twitter_x: 14, website: 16 },
    { month: "Apr", google_ads: 18, instagram: 23, twitter_x: 21, website: 29 },
    { month: "May", google_ads: 29, instagram: 23, twitter_x: 24, website: 20 },
    { month: "Jun", google_ads: 29, instagram: 13, twitter_x: 15, website: 27 },
    { month: "Jul", google_ads: 12, instagram: 25, twitter_x: 17, website: 21 },
    { month: "Aug", google_ads: 24, instagram: 26, twitter_x: 23, website: 31 },
    { month: "Sep", google_ads: 19, instagram: 27, twitter_x: 15, website: 21 },
    { month: "Oct", google_ads: 24, instagram: 26, twitter_x: 15, website: 14 },
    { month: "Nov", google_ads: 15, instagram: 21, twitter_x: 21, website: 15 },
    { month: "Dec", google_ads: 28, instagram: 26, twitter_x: 16, website: 19 }
  ];
}

function getLatestMonthlyTraffic() {
  const monthlyData = getMonthlyChannelTraffic();

  if (monthlyData.length === 0) {
    return null;
  }

  const hasMonthOrder = monthlyData.some(function (item) {
    return Number(item.month_order || 0) > 0;
  });

  if (!hasMonthOrder) {
    return monthlyData[monthlyData.length - 1];
  }

  return monthlyData.reduce(function (latest, item) {
    return Number(item.month_order || 0) > Number(latest.month_order || 0)
      ? item
      : latest;
  }, monthlyData[0]);
}

function getDailyChannelTraffic() {
  return Array.isArray(appData.daily_channel_traffic)
    ? appData.daily_channel_traffic
    : [];
}

function parseDailyTrafficDate(value) {
  if (!value) return null;

  const parsedDate = new Date(`${value}T00:00:00`);

  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

function getAggregatedDailyData(range = currentDateRange, channel = currentChannel) {
  const dailyRows = getDailyChannelTraffic();
  const cacheKey = `${range}:${channel}`;

  if (
    dailyAggregationCache
    && dailyAggregationCache.key === cacheKey
    && dailyAggregationCache.rowsReference === dailyRows
  ) {
    return dailyAggregationCache.result;
  }

  if (dailyRows.length === 0) {
    console.warn(
      "Supabase: daily_channel_traffic kosong total. Menggunakan funnel_sources sebagai fallback."
    );

    const fallbackSources = (Array.isArray(appData.sources) ? appData.sources : [])
      .filter(function (source) {
        return channel === "all" || source.name === channel;
      })
      .map(function (source) {
        const visitors = Number(source.pengunjung || 0);
        const enrolled = Number(source.berkuliah || 0);
        const conversionRate = calculateConversionRate(visitors, enrolled);

        return {
          ...source,
          pengunjung: visitors,
          daftar: Number(source.daftar || 0),
          test: Number(source.test || 0),
          daftar_ulang: Number(source.daftar_ulang || 0),
          berkuliah: enrolled,
          conversion_rate: Number(formatConversionRate(conversionRate)),
          drop_off: visitors > 0 ? Number(formatConversionRate(100 - conversionRate)) : 0
        };
      });
    const fallbackSummary = fallbackSources.reduce(function (totals, source) {
      totals.total_pengunjung += Number(source.pengunjung || 0);
      totals.total_daftar += Number(source.daftar || 0);
      totals.total_test += Number(source.test || 0);
      totals.total_daftar_ulang += Number(source.daftar_ulang || 0);
      totals.total_berkuliah += Number(source.berkuliah || 0);

      return totals;
    }, {
      total_pengunjung: 0,
      total_daftar: 0,
      total_test: 0,
      total_daftar_ulang: 0,
      total_berkuliah: 0
    });
    const fallbackResult = {
      range: range,
      channel: channel,
      latestDate: null,
      rows: [],
      sources: fallbackSources,
      summary: fallbackSummary,
      conversion_rate: calculateConversionRate(
        fallbackSummary.total_pengunjung,
        fallbackSummary.total_berkuliah
      ),
      source: "funnel_sources_fallback"
    };

    dailyAggregationCache = {
      key: cacheKey,
      rowsReference: dailyRows,
      result: fallbackResult
    };

    console.log("FINAL AGGREGATED DATA:", fallbackResult);

    return fallbackResult;
  }

  const datedRows = dailyRows
    .map(function (item) {
      return {
        item: item,
        parsedDate: parseDailyTrafficDate(item.date)
      };
    })
    .filter(function (entry) {
      return entry.parsedDate;
    });

  const latestDate = datedRows.length > 0
    ? datedRows.reduce(function (latest, entry) {
      return entry.parsedDate > latest ? entry.parsedDate : latest;
    }, datedRows[0].parsedDate)
    : null;
  let rangeRows = dailyRows;

  if (latestDate && range === "7") {
    const latestDates = [...new Set(
      datedRows.map(function (entry) {
        return entry.item.date;
      })
    )]
      .sort(function (dateA, dateB) {
        return parseDailyTrafficDate(dateB) - parseDailyTrafficDate(dateA);
      })
      .slice(0, 7);
    const latestDateSet = new Set(latestDates);

    rangeRows = datedRows
      .filter(function (entry) {
        return latestDateSet.has(entry.item.date);
      })
      .map(function (entry) {
        return entry.item;
      });
  }

  if (latestDate && range === "month") {
    rangeRows = datedRows
      .filter(function (entry) {
        return entry.parsedDate.getFullYear() === latestDate.getFullYear()
          && entry.parsedDate.getMonth() === latestDate.getMonth();
      })
      .map(function (entry) {
        return entry.item;
      });
  }

  if (latestDate && range === "year") {
    rangeRows = datedRows
      .filter(function (entry) {
        return entry.parsedDate.getFullYear() === latestDate.getFullYear();
      })
      .map(function (entry) {
        return entry.item;
      });
  }

  const filteredRows = channel === "all"
    ? rangeRows
    : rangeRows.filter(function (item) {
      return item.channel === channel;
    });
  const grouped = filteredRows.reduce(function (totals, item) {
    const channelName = item.channel;

    if (!totals[channelName]) {
      totals[channelName] = {
        pengunjung: 0,
        daftar: 0,
        test: 0,
        daftar_ulang: 0,
        berkuliah: 0
      };
    }

    totals[channelName].pengunjung += Number(item.pengunjung || 0);
    totals[channelName].daftar += Number(item.daftar || 0);
    totals[channelName].test += Number(item.test || 0);
    totals[channelName].daftar_ulang += Number(item.daftar_ulang || 0);
    totals[channelName].berkuliah += Number(item.berkuliah || 0);

    return totals;
  }, {});
  const selectedChannels = channel === "all"
    ? Object.keys(CHANNEL_TRAFFIC_KEYS)
    : [channel];
  const sources = selectedChannels.map(function (channelName, index) {
    const counts = grouped[channelName] || {
      pengunjung: 0,
      daftar: 0,
      test: 0,
      daftar_ulang: 0,
      berkuliah: 0
    };
    const visitors = Number(counts.pengunjung);
    const enrolled = Number(counts.berkuliah);
    const conversionRate = calculateConversionRate(visitors, enrolled);

    return {
      name: channelName,
      pengunjung: visitors,
      daftar: Number(counts.daftar),
      test: Number(counts.test),
      daftar_ulang: Number(counts.daftar_ulang),
      berkuliah: enrolled,
      conversion_rate: conversionRate.toFixed(2),
      drop_off: Number((100 - conversionRate).toFixed(2)),
      progression_rates: {},
      attrition_rates: {},
      ranking: index + 1,
      status: visitors === 0 ? "No Data" : conversionRate >= 5 ? "Stable" : "Alert"
    };
  });
  const summary = sources.reduce(function (totals, source) {
    totals.total_pengunjung += Number(source.pengunjung);
    totals.total_daftar += Number(source.daftar);
    totals.total_test += Number(source.test);
    totals.total_daftar_ulang += Number(source.daftar_ulang);
    totals.total_berkuliah += Number(source.berkuliah);

    return totals;
  }, {
    total_pengunjung: 0,
    total_daftar: 0,
    total_test: 0,
    total_daftar_ulang: 0,
    total_berkuliah: 0
  });
  const result = {
    range: range,
    channel: channel,
    latestDate: latestDate ? latestDate.toISOString().slice(0, 10) : null,
    rows: filteredRows,
    sources: sources,
    summary: summary,
    conversion_rate: calculateConversionRate(
      summary.total_pengunjung,
      summary.total_berkuliah
    ),
    source: "daily_channel_traffic"
  };

  dailyAggregationCache = {
    key: cacheKey,
    rowsReference: dailyRows,
    result: result
  };

  console.log("FINAL AGGREGATED DATA:", result);

  return result;
}

function getChartDataByDateRange() {
  const monthlyData = getMonthlyChannelTraffic();
  const latestMonth = getLatestMonthlyTraffic();
  const dailySources = getAggregatedDailyData(currentDateRange, "all").sources;
  const dailyVisitors = dailySources.reduce(function (totals, source) {
    totals[source.name] = Number(source.pengunjung);
    return totals;
  }, {});
  const dailyChartData = [
    {
      month: "Daily Traffic",
      google_ads: Number(dailyVisitors["Google Ads"] || 0),
      instagram: Number(dailyVisitors.Instagram || 0),
      twitter_x: Number(dailyVisitors["Twitter/X"] || 0),
      website: Number(dailyVisitors.Website || 0)
    }
  ];

  if (currentDateRange === "7") {
    dailyChartData[0].month = "7 Hari Terakhir";
    return dailyChartData;
  }

  if (currentDateRange === "month" || currentDateRange === "30") {
    return latestMonth ? [latestMonth] : dailyChartData;
  }

  if (currentDateRange === "year") {
    return monthlyData.length > 0 ? monthlyData : dailyChartData;
  }

  return [];
}

function getAggregatedYearlyData(channel = currentChannel) {
  const yearlySources = (Array.isArray(appData.sources) ? appData.sources : [])
    .filter(function (source) {
      return channel === "all" || source.name === channel;
    })
    .map(function (source) {
      const visitors = Number(source.pengunjung || 0);
      const enrolled = Number(source.berkuliah || 0);
      const conversionRate = calculateConversionRate(visitors, enrolled);

      return {
        ...source,
        pengunjung: visitors,
        daftar: Number(source.daftar || 0),
        test: Number(source.test || 0),
        daftar_ulang: Number(source.daftar_ulang || 0),
        berkuliah: enrolled,
        conversion_rate: Number(formatConversionRate(conversionRate)),
        drop_off: visitors > 0 ? Number(formatConversionRate(100 - conversionRate)) : 0
      };
    });
  const summary = yearlySources.reduce(function (totals, source) {
    totals.total_pengunjung += Number(source.pengunjung);
    totals.total_daftar += Number(source.daftar);
    totals.total_test += Number(source.test);
    totals.total_daftar_ulang += Number(source.daftar_ulang);
    totals.total_berkuliah += Number(source.berkuliah);

    return totals;
  }, {
    total_pengunjung: 0,
    total_daftar: 0,
    total_test: 0,
    total_daftar_ulang: 0,
    total_berkuliah: 0
  });

  const yearlyConversionRate = calculateConversionRate(
    summary.total_pengunjung,
    summary.total_berkuliah
  );

  return {
    range: "year",
    channel: channel,
    sources: yearlySources,
    summary: summary,
    conversion_rate: Number(formatConversionRate(yearlyConversionRate)),
    source: "funnel_sources"
  };
}

function getMonthlyChannelStageValue(monthRow, trafficKey, stage) {
  const candidateKeys = [
    `${trafficKey}_${stage}`,
    `${stage}_${trafficKey}`
  ];
  const matchingKey = candidateKeys.find(function (key) {
    return Object.prototype.hasOwnProperty.call(monthRow, key);
  });

  return matchingKey ? Number(monthRow[matchingKey] || 0) : null;
}

function getAggregatedMonthlyData(channel = currentChannel) {
  const latestMonth = getLatestMonthlyTraffic();

  if (!latestMonth) {
    console.warn("Supabase: monthly_channel_traffic kosong. Tidak ada metrik This Month.");

    return {
      range: "month",
      channel: channel,
      sources: [],
      summary: {
        total_pengunjung: 0,
        total_daftar: 0,
        total_test: 0,
        total_daftar_ulang: 0,
        total_berkuliah: 0
      },
      conversion_rate: 0,
      source: "monthly_channel_traffic"
    };
  }

  const channelEntries = Object.entries(CHANNEL_TRAFFIC_KEYS)
    .filter(function ([channelName]) {
      return channel === "all" || channelName === channel;
    });
  const hasPerChannelFunnel = channelEntries.every(function ([, trafficKey]) {
    return ["daftar", "test", "daftar_ulang", "berkuliah"].every(function (stage) {
      return getMonthlyChannelStageValue(latestMonth, trafficKey, stage) !== null;
    });
  });
  const allPerChannelEntries = Object.entries(CHANNEL_TRAFFIC_KEYS);
  const perChannelFunnelHasData = allPerChannelEntries.some(function ([, trafficKey]) {
    return ["daftar", "test", "daftar_ulang", "berkuliah"].some(function (stage) {
      return Number(getMonthlyChannelStageValue(latestMonth, trafficKey, stage) || 0) > 0;
    });
  });
  let sources = [];

  if (hasPerChannelFunnel && perChannelFunnelHasData) {
    sources = channelEntries.map(function ([channelName, trafficKey], index) {
      const visitors = Number(latestMonth[trafficKey] || 0);
      const daftar = getMonthlyChannelStageValue(latestMonth, trafficKey, "daftar");
      const test = getMonthlyChannelStageValue(latestMonth, trafficKey, "test");
      const daftarUlang = getMonthlyChannelStageValue(latestMonth, trafficKey, "daftar_ulang");
      const enrolled = getMonthlyChannelStageValue(latestMonth, trafficKey, "berkuliah");
      const conversionRate = calculateConversionRate(visitors, enrolled);

      return {
        name: channelName,
        pengunjung: visitors,
        daftar: daftar,
        test: test,
        daftar_ulang: daftarUlang,
        berkuliah: enrolled,
        conversion_rate: Number(formatConversionRate(conversionRate)),
        drop_off: visitors > 0 ? Number(formatConversionRate(100 - conversionRate)) : 0,
        progression_rates: {},
        attrition_rates: {},
        ranking: index + 1,
        status: visitors === 0 ? "No Data" : conversionRate >= 5 ? "Stable" : "Alert"
      };
    });
  } else if (channel === "all") {
    if (hasPerChannelFunnel && !perChannelFunnelHasData) {
      console.warn("Monthly per-channel funnel columns exist but contain zero data.");
    }

    sources = channelEntries.map(function ([channelName, trafficKey], index) {
      const visitors = Number(latestMonth[trafficKey] || 0);
      const daftar = Number(getMonthlyChannelStageValue(latestMonth, trafficKey, "daftar") || 0);
      const test = Number(getMonthlyChannelStageValue(latestMonth, trafficKey, "test") || 0);
      const daftarUlang = Number(
        getMonthlyChannelStageValue(latestMonth, trafficKey, "daftar_ulang") || 0
      );
      const enrolled = Number(
        getMonthlyChannelStageValue(latestMonth, trafficKey, "berkuliah") || 0
      );
      const conversionRate = calculateConversionRate(visitors, enrolled);

      return {
        name: channelName,
        pengunjung: visitors,
        daftar: daftar,
        test: test,
        daftar_ulang: daftarUlang,
        berkuliah: enrolled,
        conversion_rate: Number(formatConversionRate(conversionRate)),
        drop_off: visitors > 0 ? Number(formatConversionRate(100 - conversionRate)) : 0,
        progression_rates: {},
        attrition_rates: {},
        ranking: index + 1,
        status: visitors === 0 ? "No Data" : conversionRate >= 5 ? "Stable" : "Alert"
      };
    });
  } else {
    const [channelName, trafficKey] = channelEntries[0];
    const visitors = Number(latestMonth[trafficKey] || 0);

    if (hasPerChannelFunnel && !perChannelFunnelHasData) {
      console.warn("Monthly per-channel funnel columns exist but contain zero data.");
    } else {
      console.warn(
        `Supabase: funnel bulanan per channel ${channelName} belum tersedia. Tambahkan kolom ${trafficKey}_daftar, ${trafficKey}_test, ${trafficKey}_daftar_ulang, dan ${trafficKey}_berkuliah.`
      );
    }

    sources = [{
      name: channelName,
      pengunjung: visitors,
      daftar: 0,
      test: 0,
      daftar_ulang: 0,
      berkuliah: 0,
      conversion_rate: 0,
      drop_off: visitors > 0 ? 100 : 0,
      progression_rates: {},
      attrition_rates: {},
      ranking: 1,
      status: visitors > 0 ? "Stable" : "No Data"
    }];
  }

  let summary = sources.reduce(function (totals, source) {
    totals.total_pengunjung += Number(source.pengunjung || 0);
    totals.total_daftar += Number(source.daftar || 0);
    totals.total_test += Number(source.test || 0);
    totals.total_daftar_ulang += Number(source.daftar_ulang || 0);
    totals.total_berkuliah += Number(source.berkuliah || 0);
    return totals;
  }, {
    total_pengunjung: 0,
    total_daftar: 0,
    total_test: 0,
    total_daftar_ulang: 0,
    total_berkuliah: 0
  });

  if (channel === "all") {
    const detailSummary = summary;

    summary = {
      total_pengunjung: Object.values(CHANNEL_TRAFFIC_KEYS).reduce(function (total, trafficKey) {
        return total + Number(latestMonth[trafficKey] || 0);
      }, 0),
      total_daftar: Number(latestMonth.daftar || 0),
      total_test: Number(latestMonth.test || 0),
      total_daftar_ulang: Number(latestMonth.daftar_ulang || 0),
      total_berkuliah: Number(latestMonth.berkuliah || 0)
    };

    if (
      hasPerChannelFunnel
      && perChannelFunnelHasData
      && (
        detailSummary.total_daftar !== summary.total_daftar
        || detailSummary.total_test !== summary.total_test
        || detailSummary.total_daftar_ulang !== summary.total_daftar_ulang
        || detailSummary.total_berkuliah !== summary.total_berkuliah
      )
    ) {
      console.warn("Monthly channel detail totals do not match monthly total columns.", {
        detailSummary: detailSummary,
        monthlySummary: summary
      });
    }
  }

  return {
    range: "month",
    channel: channel,
    sources: sources,
    summary: summary,
    conversion_rate: calculateConversionRate(
      summary.total_pengunjung,
      summary.total_berkuliah
    ),
    source: "monthly_channel_traffic"
  };
}

function validateFunnelOrder(label, metrics) {
  const values = [
    Number(metrics.pengunjung ?? metrics.total_pengunjung ?? 0),
    Number(metrics.daftar ?? metrics.total_daftar ?? 0),
    Number(metrics.test ?? metrics.total_test ?? 0),
    Number(metrics.daftar_ulang ?? metrics.total_daftar_ulang ?? 0),
    Number(metrics.berkuliah ?? metrics.total_berkuliah ?? 0)
  ];
  const isValid = values.every(function (value, index) {
    return index === 0 || values[index - 1] >= value;
  });

  if (!isValid) {
    console.warn(`Invalid funnel order for ${label}.`, {
      pengunjung: values[0],
      daftar: values[1],
      test: values[2],
      daftar_ulang: values[3],
      berkuliah: values[4]
    });
  }
}

function recalculateMetricsFromChannelRows(metrics) {
  const channelRows = (Array.isArray(metrics.sources) ? metrics.sources : []).map(function (source) {
    const visitors = Number(source.pengunjung || 0);
    const enrolled = Number(source.berkuliah || 0);
    const conversionRate = calculateConversionRate(visitors, enrolled);

    return {
      ...source,
      pengunjung: visitors,
      daftar: Number(source.daftar || 0),
      test: Number(source.test || 0),
      daftar_ulang: Number(source.daftar_ulang || 0),
      berkuliah: enrolled,
      conversion_rate: Number(formatConversionRate(conversionRate)),
      drop_off: visitors > 0 ? Number(formatConversionRate(100 - conversionRate)) : 0
    };
  });
  const totals = channelRows.reduce(function (result, row) {
    result.total_pengunjung += row.pengunjung;
    result.total_daftar += row.daftar;
    result.total_test += row.test;
    result.total_daftar_ulang += row.daftar_ulang;
    result.total_berkuliah += row.berkuliah;

    return result;
  }, {
    total_pengunjung: 0,
    total_daftar: 0,
    total_test: 0,
    total_daftar_ulang: 0,
    total_berkuliah: 0
  });

  totals.total_conversion_rate = calculateConversionRate(
    totals.total_pengunjung,
    totals.total_berkuliah
  );

  console.log("CHANNEL ROWS", channelRows);
  console.log("TOTAL RECALCULATED", totals);

  return {
    ...metrics,
    sources: channelRows,
    summary: totals,
    conversion_rate: totals.total_conversion_rate
  };
}

function getMetricsByRangeAndChannel(range = currentDateRange, channel = currentChannel) {
  let metrics;

  if (range === "month" || range === "30") {
    metrics = getAggregatedMonthlyData(channel);
  } else if (range === "year") {
    metrics = getAggregatedYearlyData(channel);
  } else {
    metrics = getAggregatedDailyData("7", channel);
  }

  if (currentSearch) {
    metrics = {
      ...metrics,
      sources: (metrics.sources || []).filter(function (source) {
        const text = `${source.name} ${channelLabel(source.name)} ${statusLabel(source.status)}`.toLowerCase();
        return text.includes(currentSearch);
      })
    };
  }

  metrics = recalculateMetricsFromChannelRows(metrics);

  metrics.sources.forEach(function (source) {
    validateFunnelOrder(`${metrics.source}:${source.name}`, source);
  });
  validateFunnelOrder(`${metrics.source}:summary`, metrics.summary);

  console.log("METRICS SOURCE", {
    range: range,
    channel: channel,
    sourceTable: metrics.source,
    metrics: metrics
  });

  return metrics;
}

/* ================= FILTERED DATA ================= */
function getFilteredSources() {
  return getMetricsByRangeAndChannel(currentDateRange, currentChannel).sources;
}

function getFilteredSummary() {
  return getMetricsByRangeAndChannel(currentDateRange, currentChannel).summary;
}

function getDateRangeLabel() {
  if (currentDateRange === "month" || currentDateRange === "30") return "Bulan Ini";
  if (currentDateRange === "year") return "Tahun Ini";
  return "7 Hari Terakhir";
}

function getChannelTrafficTitle() {
  if (currentDateRange === "month" || currentDateRange === "30") {
    return "Calon Mahasiswa per Kanal Bulan Ini";
  }
  if (currentDateRange === "year") return "Calon Mahasiswa per Kanal Tiap Bulan";
  return "Calon Mahasiswa per Kanal 7 Hari Terakhir";
}

function formatAnimatedNumber(value, format, decimals) {
  if (format === "percent") {
    return `${Number(value).toFixed(decimals)}%`;
  }

  if (format === "decimal") {
    return Number(value).toFixed(decimals);
  }

  return Math.round(Number(value)).toLocaleString("id-ID");
}

function formatConversionRate(value) {
  const numericValue = Number(value);

  return Number.isFinite(numericValue) ? numericValue.toFixed(2) : "0.00";
}

function calculateConversionRate(visitors, enrolled) {
  const visitorCount = Number(visitors || 0);
  const enrolledCount = Number(enrolled || 0);

  return visitorCount === 0 ? 0 : (enrolledCount / visitorCount) * 100;
}

function animateNumber(element, targetValue, options = {}) {
  const duration = options.duration || 900;
  const format = options.format || "int";
  const decimals = Number(options.decimals || 0);
  const target = Number(targetValue);
  const startTime = performance.now();

  if (!Number.isFinite(target)) return;

  function updateFrame(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const easedProgress = 1 - Math.pow(1 - progress, 4);
    const currentValue = target * easedProgress;

    element.textContent = formatAnimatedNumber(currentValue, format, decimals);

    if (progress < 1) {
      requestAnimationFrame(updateFrame);
    } else {
      element.textContent = formatAnimatedNumber(target, format, decimals);
    }
  }

  element.textContent = formatAnimatedNumber(0, format, decimals);
  requestAnimationFrame(updateFrame);
}

function animateCountUps() {
  document.querySelectorAll("[data-count-up]").forEach(function (element) {
    animateNumber(element, element.dataset.value, {
      format: element.dataset.format || "int",
      decimals: element.dataset.decimals || 0,
      duration: 900
    });
  });
}

function animateProgressBars() {
  document.querySelectorAll(".bar-fill[data-width]").forEach(function (bar, index) {
    bar.style.width = "0%";
    bar.style.transform = "scaleX(0)";
    bar.style.transitionDelay = `${index * 110}ms`;

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        bar.style.width = `${bar.dataset.width}%`;
        bar.style.transform = "scaleX(1)";
      });
    });
  });
}

function runDashboardAnimations() {
  animateCountUps();
  animateProgressBars();
}

function getReportExportMarkup() {
  return `
    <div class="report-export">
      <button class="auth-button report-btn" type="button" data-report-toggle>
        Unduh Laporan
      </button>

      <div class="export-menu" hidden>
        <button type="button" data-export-type="pdf">Unduh PDF</button>
        <button type="button" data-export-type="csv">Unduh Excel/CSV</button>
        <button type="button" data-export-type="json">Unduh JSON</button>
      </div>
    </div>
  `;
}

function renderEmptyState() {
  app.innerHTML = `
    <section class="empty-state">
      <h2>Data tidak ditemukan</h2>
      <p>Coba ubah filter kanal, periode, atau kata pencarian.</p>
    </section>
  `;
}

/* ================= PAGE RENDER ================= */
function renderPage(page) {
  if ((page === "input" || page === "users") && currentUserProfile?.role !== "admin") {
    page = "overview";
    setActiveMenu(page);
  }
  currentPage = page;
  setActiveMenu(page);

  if (monthlyChart) {
    monthlyChart.destroy();
    monthlyChart = null;
  }

  if (sourceChart) {
    sourceChart.destroy();
    sourceChart = null;
  }
  if (overviewStageChart) {
    overviewStageChart.destroy();
    overviewStageChart = null;
  }

  if (page === "users") { renderNiskalaUsers(); return; }
  if (page === "input") { window.renderNiskalaInput(); return; }

  if (page === "assistant") {
    renderAssistantDemo();
    return;
  }

  if (page === "overview") renderOverview();
  if (page === "channel") renderChannelAnalysis();
  if (page === "funnel") renderFunnelDepth();
  if (page === "table") renderDataTable();

  app.querySelectorAll(".bar-fill[data-width]").forEach(bar => {
    bar.style.width = `${bar.dataset.width}%`;
  });
  setupReportExport();
}


function escapeNiskalaHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

async function renderNiskalaUsers(message = "") {
  app.innerHTML = `<section class="page-title"><p>ADMINISTRASI</p><h1>Pengguna</h1><span>Atur peran orang yang dapat mengakses Niskala.</span></section><section class="card"><div id="niskalaUserStatus" class="input-status" role="status">${escapeNiskalaHTML(message)}</div><div id="niskalaUserList" class="loading-state"><div class="spinner"></div><p>Memuat daftar pengguna…</p></div></section><section class="data-note"><span class="data-note-dot"></span><span>Akun baru mendapat peran Staf. Hanya Admin yang dapat mengubah peran dan mengelola data.</span></section>`;
  const list = document.getElementById("niskalaUserList");
  try {
    const { data, error } = await createSupabaseClient().from("user_profiles")
      .select("user_id, full_name, email, role, created_at").order("created_at", { ascending: false });
    if (error) throw error;
    if (!data?.length) { list.innerHTML = '<div class="empty-state"><h2>Belum ada pengguna</h2><p>Akun terdaftar akan tampil di sini.</p></div>'; return; }
    list.innerHTML = `<div class="table-wrap"><table class="data-table"><thead><tr><th>Nama</th><th>Alamat email</th><th>Peran</th><th>Tanggal bergabung</th><th>Aksi</th></tr></thead><tbody>${data.map(profile => {
      const self = profile.user_id === currentUserProfile?.user_id;
      return `<tr><td data-label="Nama">${escapeNiskalaHTML(profile.full_name || "—")}${self ? " (Anda)" : ""}</td><td data-label="Alamat email">${escapeNiskalaHTML(profile.email)}</td><td data-label="Peran"><select class="user-role-select" data-user-id="${escapeNiskalaHTML(profile.user_id)}" ${self ? "disabled" : ""}><option value="staff" ${profile.role === "staff" ? "selected" : ""}>Staf</option><option value="admin" ${profile.role === "admin" ? "selected" : ""}>Admin</option></select></td><td data-label="Tanggal bergabung">${profile.created_at ? new Date(profile.created_at).toLocaleDateString("id-ID") : "—"}</td><td data-label="Aksi"><button type="button" class="secondary-button save-user-role" data-user-id="${escapeNiskalaHTML(profile.user_id)}" ${self ? "disabled" : ""}>Simpan</button></td></tr>`;
    }).join("")}</tbody></table></div>`;
    list.querySelectorAll(".save-user-role").forEach(button => button.addEventListener("click", async () => {
      const userId = button.dataset.userId;
      const role = list.querySelector(`.user-role-select[data-user-id="${userId}"]`)?.value;
      button.disabled = true;
      try {
        const { error: updateError } = await createSupabaseClient().from("user_profiles").update({ role }).eq("user_id", userId);
        if (updateError) throw updateError;
        await renderNiskalaUsers("Peran pengguna berhasil diperbarui.");
      } catch (error) {
        document.getElementById("niskalaUserStatus").textContent = "Perubahan gagal disimpan. Pastikan migrasi peran sudah dijalankan.";
        button.disabled = false;
      }
    }));
  } catch (error) {
    console.error("Gagal memuat daftar pengguna:", error);
    list.innerHTML = '<div class="empty-state"><h2>Daftar belum dapat dimuat</h2><p>Jalankan migrasi peran Niskala di Supabase, lalu muat ulang halaman.</p></div>';
  }
}

/* ================= HELPERS ================= */
function getTotalConversionRate(metrics = getMetricsByRangeAndChannel(
  currentDateRange,
  currentChannel
)) {

  return formatConversionRate(metrics.conversion_rate);
}

function getSummaryStages(summary = getFilteredSummary()) {

  return [
    { label: "Tertarik", count: Number(summary.total_pengunjung) },
    { label: "Mendaftar", count: Number(summary.total_daftar) },
    { label: "Mengikuti Tes", count: Number(summary.total_test) },
    { label: "Daftar Ulang", count: Number(summary.total_daftar_ulang) },
    { label: "Menjadi Mahasiswa", count: Number(summary.total_berkuliah) }
  ];
}

function getHighestDrop(stages) {
  let highestDrop = {
    label: "-",
    value: 0,
    percent: 0
  };

  for (let i = 1; i < stages.length; i++) {
    const previous = stages[i - 1];
    const current = stages[i];

    if (previous.count === 0) continue;

    const dropValue = previous.count - current.count;
    const dropPercent = (dropValue / previous.count) * 100;

    if (dropValue > highestDrop.value) {
      highestDrop = {
        label: `${previous.label} ke ${current.label}`,
        value: dropValue,
        percent: dropPercent
      };
    }
  }

  return highestDrop;
}

/* ================= CAMPUSFLOW HELPERS ================= */
const CHANNEL_LABELS = {
  "Google Ads": "Iklan (Google Ads)",
  Instagram: "Instagram",
  "Twitter/X": "Twitter/X",
  Website: "Website"
};

const STATUS_LABELS = {
  Top: "Terbaik",
  Stable: "Stabil",
  Alert: "Perlu Perhatian"
};

function channelLabel(name) {
  return CHANNEL_LABELS[name] || name;
}

function statusLabel(status) {
  return STATUS_LABELS[status] || status;
}

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function getDataNoticeMarkup() {
  let sourceText = "Data contoh";

  if (activeDataSource === "SUPABASE") sourceText = "Terhubung ke Supabase";
  if (activeDataSource === "json-fallback") sourceText = "Memakai data cadangan lokal";

  return `
    <div class="data-note" role="note">
      <span class="data-note-dot"></span>
      <span><strong>${sourceText}.</strong> Angka pada dasbor ini adalah <strong>data contoh</strong> untuk demonstrasi, bukan data resmi kampus.</span>
    </div>
  `;
}

function renderSourceBars(sources) {
  const maxVisitors = Math.max(...sources.map(function (s) { return Number(s.pengunjung); }), 1);

  return sources.map(function (source) {
    const width = (Number(source.pengunjung) / maxVisitors) * 100;

    return `
      <div class="source-row">
        <div class="source-row-top">
          <strong>${channelLabel(source.name)}</strong>
          <span><span data-count-up data-value="${Number(source.pengunjung)}">${Number(source.pengunjung).toLocaleString("id-ID")}</span> tertarik &middot; ${formatConversionRate(source.conversion_rate)}% jadi mahasiswa</span>
        </div>
        <div class="bar-bg"><div class="bar-fill source-fill" data-width="${width}" style="width: 0%"></div></div>
      </div>
    `;
  }).join("");
}

function getStepRows(stages) {
  const rows = [];

  for (let i = 1; i < stages.length; i++) {
    const prev = stages[i - 1];
    const cur = stages[i];
    const keep = prev.count === 0 ? 0 : (cur.count / prev.count) * 100;

    rows.push({
      from: prev.label,
      to: cur.label,
      keep: keep,
      lost: prev.count - cur.count
    });
  }

  return rows;
}

/* ================= OVERVIEW ================= */
function renderOverview() {
  const metrics = getMetricsByRangeAndChannel(currentDateRange, currentChannel);
  const filteredSources = metrics.sources;

  if (filteredSources.length === 0) {
    renderEmptyState();
    return;
  }

  const summary = metrics.summary;
  const stages = getSummaryStages(summary);
  const highestDrop = getHighestDrop(stages);
  const first = stages[0].count;

  const bestSource = [...filteredSources].sort(function (a, b) {
    return Number(b.conversion_rate) - Number(a.conversion_rate);
  })[0];

  const last = stages[stages.length - 1];
  const scale = Math.max(1, ...stages.map(stage => stage.count));
  const contour = (fraction) => stages.map((stage, index) => {
    const y = 75 + (fraction - 0.5) * 132 * stage.count / scale;
    return [60 + index * 120, y].join(",");
  });
  const outline = [...contour(0), ...contour(1).reverse()].join(" ");
  const lines = Array.from({length: 15}, (_, i) =>
    `<polyline points="${contour((i + 1) / 16).join(" ")}"/>`).join("");
  const columns = stages.map((stage, index) => {
    const height = 132 * stage.count / scale;
    return `<rect x="${34 + index * 120}" y="${145 - height}" width="52" height="${height}" rx="3"/>`;
  }).join("");
  const labels = stages.map((stage, index) => {
    const previous = stages[index - 1];
    const share = first ? 100 * stage.count / first : 0;
    const loss = previous && previous.count ? (1 - stage.count / previous.count) * 100 : null;
    return `<li><button type="button" data-stage="${index}" aria-pressed="false"><span>${stage.label}</span><b>${stage.count.toLocaleString("id-ID")}</b>
      <small>${share.toFixed(1)}% dari awal</small>
      ${loss === null ? "" : `<small>Turun ${loss.toFixed(1)}%</small>`}</button></li>`;
  }).join("");
  app.innerHTML = `
    <div class="atlas-desk">
      <header class="deskhead"><h1>Arus <em>penerimaan.</em></h1><span>${getDateRangeLabel()}</span></header>
      <section class="analysis"><div class="metric"><span class="mono">KONVERSI AKHIR</span>
        <strong>${getTotalConversionRate(metrics)}%</strong>
        <p>${last.count.toLocaleString("id-ID")} dari ${first.toLocaleString("id-ID")} calon mahasiswa akhirnya berkuliah.</p></div>
        <div class="flow" data-view="ribbon"><div class="flow-tools"><h2>Profil perjalanan</h2>
          <div class="flow-switch" role="group" aria-label="Bentuk grafik">
            <button type="button" data-view="ribbon" aria-pressed="true">Alur</button>
            <button type="button" data-view="bars" aria-pressed="false">Batang</button>
          </div></div>
          <svg viewBox="0 0 600 150" preserveAspectRatio="none" aria-hidden="true">
            <g class="flow-ribbon"><polygon points="${outline}"/>${lines}</g>
            <g class="flow-bars">${columns}</g>
            <line class="flow-guide" x1="60" x2="60" y1="0" y2="150"/></svg>
          <ol class="stages" aria-label="Jumlah dan proporsi per tahap">${labels}</ol></div></section>
      <div class="lower"><section class="ledger"><h2>Kontribusi kanal</h2>
        <table><thead><tr><th>Kanal</th><th>Tertarik</th><th>Mahasiswa</th><th>Konversi</th></tr></thead>
        <tbody>${filteredSources.map(source => `<tr><th scope="row">${escapeNiskalaHTML(channelLabel(source.name))}</th>
          <td>${Number(source.pengunjung).toLocaleString("id-ID")}</td><td>${Number(source.berkuliah).toLocaleString("id-ID")}</td>
          <td>${formatConversionRate(source.conversion_rate)}%</td></tr>`).join("")}</tbody></table></section>
        <aside><div class="mono">TEMUAN UTAMA</div><h2>${highestDrop.label}</h2>
        <p>Penurunan terbesar: ${highestDrop.value.toLocaleString("id-ID")} orang (${highestDrop.percent.toFixed(1)}%).</p>
        <p>Kanal terbaik: <b>${escapeNiskalaHTML(channelLabel(bestSource.name))}</b> · ${formatConversionRate(bestSource.conversion_rate)}% konversi.</p>
        ${getReportExportMarkup()}</aside></div>${getDataNoticeMarkup()}</div>`;

  const flow = app.querySelector(".flow");
  const chart = flow.querySelector("svg");
  const guide = flow.querySelector(".flow-guide");
  const choices = [...flow.querySelectorAll("[data-stage]")];
  function selectStage(index) {
    guide.style.transform = `translateX(${120 * index}px)`;
    choices.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  }
  choices.forEach((button, index) => {
    button.addEventListener("focus", () => selectStage(index));
    button.addEventListener("click", () => selectStage(index));
    button.addEventListener("pointerenter", () => selectStage(index));
  });
  function inspectPoint(event) {
    const bounds = chart.getBoundingClientRect();
    const index = Math.floor((event.clientX - bounds.left) / bounds.width * stages.length);
    selectStage(Math.max(0, Math.min(stages.length - 1, index)));
  }
  chart.addEventListener("pointermove", inspectPoint);
  chart.addEventListener("pointerdown", inspectPoint);
  const modes = [...flow.querySelectorAll(".flow-switch button")];
  modes.forEach(button => button.addEventListener("click", () => {
    flow.dataset.view = button.dataset.view;
    modes.forEach(mode => mode.setAttribute("aria-pressed", String(mode === button)));
  }));
  selectStage(0);

}

/* ================= CHANNEL ANALYSIS ================= */
function renderChannelAnalysis() {
  const metrics = getMetricsByRangeAndChannel(currentDateRange, currentChannel);
  const filteredSources = metrics.sources;

  if (filteredSources.length === 0) {
    renderEmptyState();
    return;
  }

  const channelCards = filteredSources.map(function (source) {
    const badgeClass = source.status === "Alert" ? "risk" : "stable";

    return `
      <div class="channel-card">
        <div class="channel-top">
          <h2>${channelLabel(source.name)}</h2>
          <span class="badge ${badgeClass}">${statusLabel(source.status)}</span>
        </div>

        <p class="label">Calon mahasiswa tertarik</p>
        <h3 data-count-up data-value="${Number(source.pengunjung)}">${Number(source.pengunjung).toLocaleString("id-ID")}</h3>

        <div class="channel-stats">
          <div>
            <span>Jadi mahasiswa</span>
            <strong data-count-up data-value="${Number(source.berkuliah)}">${source.berkuliah}</strong>
          </div>

          <div>
            <span>Konversi</span>
            <strong data-count-up data-value="${Number(source.conversion_rate)}" data-format="percent" data-decimals="2">${formatConversionRate(source.conversion_rate)}%</strong>
          </div>
        </div>
      </div>
    `;
  }).join("");

  app.innerHTML = `
    ${getDataNoticeMarkup()}

    <section class="page-title">
      <p>SUMBER INFORMASI</p>
      <h1>Analisis Kanal</h1>
      <span>${getDateRangeLabel()}: perbandingan jumlah dan konversi dari setiap sumber informasi kampus.</span>
    </section>

    <section class="channel-grid">
      ${channelCards}
    </section>

    <section class="dashboard-grid">
      <div class="card">
        <h2>${getChannelTrafficTitle()}</h2>
        <p class="label">${getDateRangeLabel()}: jumlah calon mahasiswa tertarik dari tiap kanal.</p>
        <div class="chart-box"><canvas id="monthlyChart"></canvas></div>
      </div>

      <div class="card">
        <h2>Porsi Sumber</h2>
        <p class="label">Perbandingan kontribusi tiap kanal.</p>
        <div class="chart-box chart-small"><canvas id="sourceChart"></canvas></div>
      </div>
    </section>
  `;

  renderMonthlyChart();
  renderSourceChart(filteredSources);
}

/* ================= FUNNEL DEPTH ================= */
function renderFunnelDepth() {
  const metrics = getMetricsByRangeAndChannel(currentDateRange, currentChannel);
  const filteredSources = metrics.sources;

  if (filteredSources.length === 0) {
    renderEmptyState();
    return;
  }

  const stages = getSummaryStages(metrics.summary);
  const highestDrop = getHighestDrop(stages);
  const stepRows = getStepRows(stages).map(function (row) {
    const isWorst = `${row.from} ke ${row.to}` === highestDrop.label;

    return `
      <div class="step-row ${isWorst ? "is-worst" : ""}">
        <div>
          <strong>${row.from} &rarr; ${row.to}</strong>
          <span>${row.lost.toLocaleString("id-ID")} orang tidak lanjut</span>
        </div>
        <div class="step-rate">
          <b data-count-up data-value="${row.keep.toFixed(1)}" data-format="percent" data-decimals="1">${row.keep.toFixed(1)}%</b>
          <small>lanjut</small>
        </div>
      </div>
    `;
  }).join("");

  app.innerHTML = `
    ${getDataNoticeMarkup()}

    <section class="page-title">
      <p>KEDALAMAN CORONG</p>
      <h1>Analisis Tahapan</h1>
      <span>Lihat ${getDateRangeLabel().toLowerCase()} perjalanan calon mahasiswa dan temukan tahap tempat mereka paling banyak berhenti.</span>
    </section>

    <section class="dashboard-grid">
      <div class="card">
        <h2>Tahapan Perjalanan</h2>
        <div id="depthFunnel"></div>
      </div>

      <aside>
        <div class="card friction-card">
          <h2>Tahap Paling Rawan</h2>
          <p>
            Sebanyak <strong>${highestDrop.percent.toFixed(1)}%</strong> calon mahasiswa berhenti
            pada tahap <strong>${highestDrop.label}</strong>. Tahap ini perlu perhatian lebih,
            misalnya lewat pengingat atau pendampingan.
          </p>
        </div>

        <div class="card">
          <h3>Hasil Akhir</h3>
          <div class="final-yield" data-count-up data-value="${getTotalConversionRate(metrics)}" data-format="percent" data-decimals="2">${getTotalConversionRate(metrics)}%</div>
          <p>Dari tertarik sampai resmi menjadi mahasiswa.</p>
          ${getReportExportMarkup()}
        </div>
      </aside>
    </section>

    <section class="card">
      <div class="section-header">
        <div>
          <h2>Perpindahan Antar Tahap</h2>
          <span>Berapa persen yang lanjut ke tahap berikutnya</span>
        </div>
      </div>
      <div class="step-list">${stepRows}</div>
    </section>
  `;

  renderFunnelBars("depthFunnel", stages);
}

/* ================= DATA TABLE ================= */
function renderDataTable() {
  const metrics = getMetricsByRangeAndChannel(currentDateRange, currentChannel);
  const filteredSources = metrics.sources;

  if (filteredSources.length === 0) {
    renderEmptyState();
    return;
  }

  const summary = metrics.summary;

  const rows = filteredSources.map(function (source) {
    const badgeClass = source.status === "Alert" ? "risk" : "stable";

    return `
      <tr>
        <td data-label="Sumber"><strong>${channelLabel(source.name)}</strong></td>
        <td data-label="Tertarik" data-count-up data-value="${Number(source.pengunjung)}">${Number(source.pengunjung).toLocaleString("id-ID")}</td>
        <td data-label="Mendaftar" data-count-up data-value="${Number(source.daftar)}">${Number(source.daftar).toLocaleString("id-ID")}</td>
        <td data-label="Mengikuti Tes" data-count-up data-value="${Number(source.test)}">${Number(source.test).toLocaleString("id-ID")}</td>
        <td data-label="Daftar Ulang" data-count-up data-value="${Number(source.daftar_ulang)}">${Number(source.daftar_ulang).toLocaleString("id-ID")}</td>
        <td data-label="Mahasiswa" data-count-up data-value="${Number(source.berkuliah)}">${Number(source.berkuliah).toLocaleString("id-ID")}</td>
        <td data-label="Konversi" data-count-up data-value="${Number(source.conversion_rate)}" data-format="percent" data-decimals="2">${formatConversionRate(source.conversion_rate)}%</td>
        <td data-label="Status"><span class="badge ${badgeClass}">${statusLabel(source.status)}</span></td>
      </tr>
    `;
  }).join("");

  app.innerHTML = `
    ${getDataNoticeMarkup()}

    <section class="page-title">
      <p>DATA LENGKAP</p>
      <h1>Tabel Data Penerimaan</h1>
      <span>Lihat ${getDateRangeLabel().toLowerCase()} angka tiap tahap berdasarkan sumber informasi.</span>
    </section>

    <section class="summary summary-3">
      <div class="summary-card">
        <h3>Total Tertarik</h3>
        <p data-count-up data-value="${summary.total_pengunjung}">${summary.total_pengunjung.toLocaleString("id-ID")}</p>
      </div>

      <div class="summary-card">
        <h3>Rata-rata Konversi</h3>
        <p data-count-up data-value="${getTotalConversionRate(metrics)}" data-format="percent" data-decimals="2">${getTotalConversionRate(metrics)}%</p>
      </div>

      <div class="summary-card">
        <h3>Kanal Aktif</h3>
        <p data-count-up data-value="${filteredSources.length}">${filteredSources.length}</p>
      </div>
    </section>

    <section class="card">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Sumber Informasi</th>
              <th>Tertarik</th>
              <th>Mendaftar</th>
              <th>Mengikuti Tes</th>
              <th>Daftar Ulang</th>
              <th>Menjadi Mahasiswa</th>
              <th>Konversi</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            ${rows}

            <tr class="total-row">
              <td data-label="Sumber">TOTAL</td>
              <td data-label="Tertarik" data-count-up data-value="${summary.total_pengunjung}">${summary.total_pengunjung.toLocaleString("id-ID")}</td>
              <td data-label="Mendaftar" data-count-up data-value="${summary.total_daftar}">${summary.total_daftar.toLocaleString("id-ID")}</td>
              <td data-label="Mengikuti Tes" data-count-up data-value="${summary.total_test}">${summary.total_test.toLocaleString("id-ID")}</td>
              <td data-label="Daftar Ulang" data-count-up data-value="${summary.total_daftar_ulang}">${summary.total_daftar_ulang.toLocaleString("id-ID")}</td>
              <td data-label="Mahasiswa" data-count-up data-value="${summary.total_berkuliah}">${summary.total_berkuliah.toLocaleString("id-ID")}</td>
              <td data-label="Konversi" data-count-up data-value="${getTotalConversionRate(metrics)}" data-format="percent" data-decimals="2">${getTotalConversionRate(metrics)}%</td>
              <td data-label="Status">Keseluruhan</td>
            </tr>
          </tbody>
        </table>
      </div>
      ${getReportExportMarkup()}
    </section>
  `;
}

/* ================= FUNNEL BAR ================= */
function renderFunnelBars(containerId, stages) {
  const container = document.getElementById(containerId);
  const firstCount = stages[0].count;
  const highestDrop = getHighestDrop(stages);

  container.innerHTML = stages.map(function (stage, index) {
    const width = firstCount === 0 ? 0 : (stage.count / firstCount) * 100;

    let dropText = "";
    let worstClass = "";

    if (index > 0) {
      const previous = stages[index - 1];

      if (previous.count > 0) {
        const drop = previous.count - stage.count;
        const dropPercent = (drop / previous.count) * 100;

        if (`${previous.label} ke ${stage.label}` === highestDrop.label) {
          worstClass = "is-worst";
        }

        dropText = `
          <div class="drop">
            &darr; ${dropPercent.toFixed(1)}% berhenti sebelum tahap ini
          </div>
        `;
      }
    }

    return `
      <div class="funnel-stage ${worstClass}">
        <div class="stage-label">
          <strong><i class="stage-dot stage-dot-${index + 1}"></i>${stage.label}</strong>
          <span data-count-up data-value="${stage.count}">${stage.count.toLocaleString("id-ID")}</span>
        </div>

        <div class="bar-bg">
          <div class="bar-fill bar-${index + 1}" data-width="${width}" style="width: 0%"></div>
        </div>

        ${dropText}
      </div>
    `;
  }).join("");
}

/* ================= CHART ================= */
function getSmoothChartOptions() {
  const textColor = cssVar("--muted") || "#64748b";
  const gridColor = cssVar("--chart-grid") || "rgba(15,23,42,0.06)";

  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    hover: {
      mode: "nearest",
      intersect: true,
      animationDuration: 250
    },
    plugins: {
      legend: {
        labels: {
          color: textColor,
          usePointStyle: true,
          pointStyle: "circle",
          boxWidth: 8
        }
      },
      tooltip: {
        padding: 12,
        cornerRadius: 10,
        backgroundColor: "rgba(15,23,42,0.92)"
      }
    },
    scales: {
      x: {
        ticks: { color: textColor },
        grid: { display: false }
      },
      y: {
        beginAtZero: true,
        ticks: { color: textColor },
        grid: { color: gridColor }
      }
    }
  };
}

const CHANNEL_COLORS = {
  "Google Ads": "79, 70, 229",
  Instagram: "139, 92, 246",
  "Twitter/X": "56, 189, 248",
  Website: "20, 184, 166"
};

function getVisibleChannelNames() {
  return getFilteredSources().map(function (source) {
    return source.name;
  });
}

function showChartValues(canvas, rows) {
  const list = document.createElement("dl");
  list.className = "chart-values";
  for (const [label, value] of rows) {
    const term = document.createElement("dt");
    const count = document.createElement("dd");
    term.textContent = label;
    count.textContent = value;
    list.append(term, count);
  }
  canvas.replaceWith(list);
}

function renderMonthlyChart() {

  const monthlyData = getChartDataByDateRange();
  const visible = getVisibleChannelNames();

  const labels = monthlyData.map(item => item.month);

  const channelSeries = [
    { name: "Google Ads", key: "google_ads" },
    { name: "Instagram", key: "instagram" },
    { name: "Twitter/X", key: "twitter_x" },
    { name: "Website", key: "website" }
  ].filter(function (series) {
    return visible.includes(series.name);
  });

  const canvas = document.getElementById("monthlyChart");
  if (typeof Chart === "undefined") {
    showChartValues(canvas, monthlyData.flatMap(point => channelSeries.map(series => [
      point.month + " · " + channelLabel(series.name), Number(point[series.key] || 0).toLocaleString("id-ID")
    ])));
    return;
  }
  const ctx = canvas.getContext("2d");

  if (monthlyChart) {
    monthlyChart.destroy();
    monthlyChart = null;
  }

  monthlyChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels: labels,
      datasets: channelSeries.map(function (series) {
        const rgb = CHANNEL_COLORS[series.name];

        return {
          label: channelLabel(series.name),
          data: monthlyData.map(item => item[series.key]),
          backgroundColor: `rgba(${rgb}, 0.78)`,
          hoverBackgroundColor: `rgba(${rgb}, 1)`,
          borderRadius: 8,
          borderSkipped: false
        };
      })
    },
    options: getSmoothChartOptions()
  });
}

function renderSourceChart(sources) {
  const canvas = document.getElementById("sourceChart");

  if (!canvas) return;
  if (typeof Chart === "undefined") {
    const total = sources.reduce((sum, source) => sum + Number(source.pengunjung), 0);
    showChartValues(canvas, sources.map(source => [
      channelLabel(source.name), formatConversionRate(total ? 100 * source.pengunjung / total : 0) + "%"
    ]));
    return;
  }

  if (sourceChart) {
    sourceChart.destroy();
    sourceChart = null;
  }

  sourceChart = new Chart(canvas.getContext("2d"), {
    type: "doughnut",
    data: {
      labels: sources.map(function (s) { return channelLabel(s.name); }),
      datasets: [{
        data: sources.map(function (s) { return Number(s.pengunjung); }),
        backgroundColor: sources.map(function (s) {
          return `rgba(${CHANNEL_COLORS[s.name] || "100, 116, 139"}, 0.85)`;
        }),
        borderColor: cssVar("--card") || "#ffffff",
        borderWidth: 3,
        hoverOffset: 10
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "62%",
      animation: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            color: cssVar("--muted") || "#64748b",
            usePointStyle: true,
            pointStyle: "circle",
            boxWidth: 8
          }
        }
      }
    }
  });
}

/* ================= DOWNLOAD REPORT ================= */
function getReportFileName(extension) {
  const period = getDateRangeLabel().toLowerCase().replace(/\s+/g, "-");
  const channel = (currentChannel === "all" ? "all-channels" : currentChannel)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return `campusflow-laporan-${period}-${channel}.${extension}`;
}

function getCurrentReportData() {
  if (!appData) {
    return null;
  }

  const summary = getFilteredSummary();
  const funnelData = getSummaryStages();
  const sources = getFilteredSources();
  const highestDrop = getHighestDrop(funnelData);
  const bestSource = sources.length > 0
    ? [...sources].sort(function (a, b) {
      return Number(b.conversion_rate) - Number(a.conversion_rate);
    })[0]
    : null;

  return {
    title: "Laporan Niskala",
    metadata: appData.metadata || {},
    selectedPeriod: getDateRangeLabel(),
    selectedChannel: currentChannel === "all" ? "Semua Kanal" : currentChannel,
    selectedPeriodValue: currentDateRange,
    summary: summary,
    funnelData: funnelData,
    sources: sources,
    chartData: getChartDataByDateRange(),
    highestDrop: highestDrop,
    bestSource: bestSource,
    generatedAt: new Date().toLocaleString("id-ID")
  };
}

function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type: type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  URL.revokeObjectURL(url);
}

function downloadJSONReport() {
  const reportData = getCurrentReportData();

  if (!reportData) {
    alert("Data belum siap.");
    return;
  }

  const jsonData = JSON.stringify(reportData, null, 2);
  downloadBlob(jsonData, getReportFileName("json"), "application/json");
}

function escapeCSVValue(value) {
  const text = String(value ?? "");

  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

function addCSVRow(rows, values) {
  rows.push(values.map(escapeCSVValue).join(","));
}

function downloadCSVReport() {
  const reportData = getCurrentReportData();

  if (!reportData) {
    alert("Data belum siap.");
    return;
  }

  const rows = [];

  addCSVRow(rows, ["Laporan Niskala"]);
  addCSVRow(rows, ["Dibuat Pada", reportData.generatedAt]);
  addCSVRow(rows, ["Periode", reportData.selectedPeriod]);
  addCSVRow(rows, ["Kanal", reportData.selectedChannel]);
  rows.push("");

  addCSVRow(rows, ["Ringkasan"]);
  addCSVRow(rows, ["Metrik", "Nilai"]);
  addCSVRow(rows, ["Total Tertarik", reportData.summary.total_pengunjung]);
  addCSVRow(rows, ["Total Mendaftar", reportData.summary.total_daftar]);
  addCSVRow(rows, ["Tingkat Konversi", `${getTotalConversionRate()}%`]);
  rows.push("");

  addCSVRow(rows, ["Data Tahapan"]);
  addCSVRow(rows, ["Tahap", "Jumlah"]);
  reportData.funnelData.forEach(function (stage) {
    addCSVRow(rows, [stage.label, stage.count]);
  });
  rows.push("");

  addCSVRow(rows, ["Data Kanal"]);
  addCSVRow(rows, [
    "Sumber Informasi",
    "Tertarik",
    "Mendaftar",
    "Mengikuti Tes",
    "Daftar Ulang",
    "Menjadi Mahasiswa",
    "Konversi",
    "Status"
  ]);

  reportData.sources.forEach(function (source) {
    addCSVRow(rows, [
      source.name,
      source.pengunjung,
      source.daftar,
      source.test,
      source.daftar_ulang,
      source.berkuliah,
      `${formatConversionRate(source.conversion_rate)}%`,
      source.status
    ]);
  });

  downloadBlob(rows.join("\n"), getReportFileName("csv"), "text/csv;charset=utf-8");
}

function addPDFLine(doc, label, value, x, y) {
  doc.text(`${label}: ${value}`, x, y);
}

function downloadPDFReport() {
  const reportData = getCurrentReportData();

  if (!reportData) {
    alert("Data belum siap.");
    return;
  }

  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert("Library PDF belum siap. Coba refresh halaman.");
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const left = 14;
  let y = 18;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Laporan Niskala", left, y);

  y += 10;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  addPDFLine(doc, "Dibuat Pada", reportData.generatedAt, left, y);
  y += 6;
  addPDFLine(doc, "Periode", reportData.selectedPeriod, left, y);
  y += 6;
  addPDFLine(doc, "Kanal", reportData.selectedChannel, left, y);

  y += 12;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Ringkasan", left, y);

  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  addPDFLine(doc, "Total Tertarik", reportData.summary.total_pengunjung.toLocaleString("id-ID"), left, y);
  y += 6;
  addPDFLine(doc, "Total Mendaftar", reportData.summary.total_daftar.toLocaleString("id-ID"), left, y);
  y += 6;
  addPDFLine(doc, "Tingkat Konversi", `${getTotalConversionRate()}%`, left, y);

  y += 12;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Tahapan Perjalanan", left, y);

  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  reportData.funnelData.forEach(function (stage) {
    addPDFLine(doc, stage.label, stage.count.toLocaleString("id-ID"), left, y);
    y += 6;
  });

  y += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Temuan", left, y);

  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  addPDFLine(doc, "Paling Banyak Berhenti", `${reportData.highestDrop.percent.toFixed(1)}% (${reportData.highestDrop.label})`, left, y);
  y += 6;
  addPDFLine(doc, "Jumlah Tidak Lanjut", reportData.highestDrop.value.toLocaleString("id-ID"), left, y);
  y += 6;
  addPDFLine(
    doc,
    "Sumber Terbaik",
    reportData.bestSource
      ? `${reportData.bestSource.name} (${formatConversionRate(reportData.bestSource.conversion_rate)}%)`
      : "-",
    left,
    y
  );

  if (monthlyChart) {
    try {
      const chartImage = monthlyChart.toBase64Image();
      y += 12;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.text("Cuplikan Grafik", left, y);
      y += 5;
      doc.addImage(chartImage, "PNG", left, y, 180, 80);
    } catch (error) {
      console.warn("Chart image tidak bisa ditambahkan ke PDF:", error);
    }
  }

  doc.save(getReportFileName("pdf"));
}

function setupReportExport() {
  document.querySelectorAll("[data-report-toggle]").forEach(function (toggle) {
    toggle.onclick = function () {
      const exportMenu = toggle.closest(".report-export").querySelector(".export-menu");
      exportMenu.hidden = !exportMenu.hidden;
    };
  });

  document.querySelectorAll("[data-export-type]").forEach(function (button) {
    button.onclick = function () {
      const exportMenu = button.closest(".export-menu");
      const exportType = button.dataset.exportType;

      exportMenu.hidden = true;

      if (exportType === "pdf") downloadPDFReport();
      if (exportType === "csv") downloadCSVReport();
      if (exportType === "json") downloadJSONReport();
    };
  });
}

function downloadReport() {
  downloadJSONReport();
}

/* ================= TAMPILAN: MENU PONSEL, TEMA, LIHAT SANDI ================= */
function setupUIShell() {
  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebarBackdrop");
  const menuToggle = document.getElementById("menuToggle");
  const themeToggle = document.getElementById("themeToggle");
  const themeLabel = document.getElementById("themeLabel");

  const railToggle = document.getElementById("railToggle");
  railToggle.addEventListener("click", () => {
    const collapsed = dashboardPage.classList.toggle("rail-collapsed");
    railToggle.setAttribute("aria-expanded", String(!collapsed));
    railToggle.setAttribute("aria-label", collapsed ? "Perluas navigasi" : "Ringkas navigasi");
  });
  sidebar.querySelectorAll(".menu-item, .logout-btn").forEach(button => {
    button.title = button.textContent.trim();
  });

  function closeSidebar() {
    if (sidebar) sidebar.classList.remove("open");
    if (backdrop) backdrop.classList.remove("show");
  }

  if (menuToggle) {
    menuToggle.addEventListener("click", function () {
      sidebar.classList.toggle("open");
      backdrop.classList.toggle("show");
    });
  }

  if (backdrop) backdrop.addEventListener("click", closeSidebar);

  document.querySelectorAll(".menu-item").forEach(function (item) {
    item.addEventListener("click", closeSidebar);
  });

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);

    if (themeLabel) {
      themeLabel.textContent = theme === "dark" ? "Mode Terang" : "Mode Gelap";
    }
  }

  let savedTheme = "dark";

  try {
    savedTheme = localStorage.getItem("campusflow-theme") || "dark";
  } catch (error) {
    savedTheme = "light";
  }

  applyTheme(savedTheme);

  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";

      applyTheme(next);

      try {
        localStorage.setItem("campusflow-theme", next);
      } catch (error) {
        console.warn("Tema tidak bisa disimpan:", error);
      }

      if (appData) renderPage(currentPage);
    });
  }

  document.querySelectorAll(".toggle-password").forEach(function (button) {
    button.addEventListener("click", function () {
      const input = document.getElementById(button.dataset.target);
      const show = input.type === "password";

      input.type = show ? "text" : "password";
      button.textContent = show ? "Sembunyi" : "Lihat";
    });
  });
}

setupUIShell();

/* ================= PINTASAN "/" UNTUK PENCARIAN ================= */
document.addEventListener("keydown", function (event) {
  if (event.key !== "/" || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;

  const search = document.getElementById("searchInput");

  if (search) {
    event.preventDefault();
    search.focus();
  }
});

/* ================= TOAST ================= */
function showToast(title, message) {
  const root = document.getElementById("toastRoot");
  if (!root) return;

  root.innerHTML = "";

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  toast.innerHTML =
    '<span class="toast-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>' +
    '<div class="toast-text"><strong></strong><span></span></div>' +
    '<button type="button" class="toast-close" aria-label="Tutup notifikasi">&times;</button>' +
    '<i class="toast-bar"></i>';
  toast.querySelector("strong").textContent = title;
  toast.querySelector(".toast-text span").textContent = message;
  root.appendChild(toast);

  let timer = null;

  function closeToast() {
    clearTimeout(timer);
    toast.classList.add("is-leaving");
    setTimeout(function () { toast.remove(); }, 320);
  }

  toast.querySelector(".toast-close").addEventListener("click", closeToast);
  timer = setTimeout(closeToast, 3500);
}

/* ================= AI ASSISTANT (DEMO, belum terhubung ke AI) ================= */
/* ================= ASISTEN AI CAMPUSFLOW ================= */

// URL Production n8n melalui tunnel ngrok. Terminal ngrok harus tetap aktif.
const N8N_WEBHOOK_URL =
  "https://petunia-immersion-gopher.ngrok-free.dev/webhook/campusflow-ai";

let assistantMessages = [];

const ASSISTANT_SUGGESTIONS = [
  "Berapa Instagram hari ini?",
  "Berapa calon mahasiswa yang tertarik?",
  "Di tahap mana paling banyak yang berhenti?",
  "Kanal mana yang menghasilkan konversi tertinggi?",
  "Berapa tingkat konversi penerimaan?",
  "Ringkas perjalanan calon mahasiswa"
];

function getAssistantChannel(question) {
  const text = question.toLowerCase();
  if (text.includes("instagram") || text.includes("ig")) return "Instagram";
  if (text.includes("google ads") || text.includes("google")) return "Google Ads";
  if (text.includes("twitter") || text.includes("x")) return "Twitter/X";
  if (text.includes("website")) return "Website";
  return null;
}

function getTodayIsoDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date()).reduce(function (result, part) {
    if (part.type !== "literal") result[part.type] = part.value;
    return result;
  }, {});
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function getLocalAssistantAnswer(question) {
  const text = question.toLowerCase();
  const channel = getAssistantChannel(question);
  const asksToday = /hari ini|today|sekarang/.test(text);
  const asksVisitors = /berapa|jumlah|banyak|tertarik|pengunjung|calon/.test(text);

  if (channel && asksToday && asksVisitors) {
    const today = getTodayIsoDate();
    const rows = getDailyChannelTraffic().filter(item => item.date === today && item.channel === channel);
    if (!rows.length) return `Belum ada catatan untuk ${channel} pada hari ini (${today}).`;
    const visitors = rows.reduce((total, item) => total + Number(item.pengunjung || 0), 0);
    return `${channel} memiliki ${visitors.toLocaleString("id-ID")} calon mahasiswa tertarik hari ini (${today}).`;
  }

  if (/hari ini|today|sekarang/.test(text) && asksVisitors) {
    const today = getTodayIsoDate();
    const rows = getDailyChannelTraffic().filter(item => item.date === today);
    if (!rows.length) return `Belum ada catatan penerimaan untuk hari ini (${today}).`;
    const total = rows.reduce((sum, item) => sum + Number(item.pengunjung || 0), 0);
    return `Total semua kanal adalah ${total.toLocaleString("id-ID")} calon mahasiswa tertarik hari ini (${today}).`;
  }

  const metrics = getMetricsByRangeAndChannel(currentDateRange, currentChannel);
  const summary = metrics.summary;

  if (/calon mahasiswa.*tertarik|total.*tertarik|jumlah.*pengunjung|berapa.*tertarik/.test(text)) {
    return `Ada ${Number(summary.total_pengunjung || 0).toLocaleString("id-ID")} calon mahasiswa tertarik pada periode ${getDateRangeLabel().toLowerCase()}.`;
  }

  if (/tingkat konversi|konversi penerimaan|conversion/.test(text)) {
    return `Tingkat konversi penerimaan adalah ${formatConversionRate(metrics.conversion_rate)}% pada periode ${getDateRangeLabel().toLowerCase()}.`;
  }

  if (/tahap.*berhenti|paling banyak.*berhenti|drop.?off|berkurang/.test(text)) {
    const highestDrop = getHighestDrop(getSummaryStages(summary));
    return `Penurunan terbesar terjadi pada tahap ${highestDrop.label}, yaitu ${highestDrop.value.toLocaleString("id-ID")} calon mahasiswa (${highestDrop.percent.toFixed(1)}%).`;
  }

  if (/kanal.*(tertinggi|terbaik)|konversi.*kanal|kanal.*menghasilkan/.test(text)) {
    const best = [...(metrics.sources || [])].sort((a, b) => Number(b.conversion_rate) - Number(a.conversion_rate))[0];
    if (best) return `${channelLabel(best.name)} memiliki konversi tertinggi, yaitu ${formatConversionRate(best.conversion_rate)}%.`;
  }

  if (/ringkas|rangkum|summary|perjalanan/.test(text)) {
    return `Ringkasan ${getDateRangeLabel().toLowerCase()}: ${Number(summary.total_pengunjung || 0).toLocaleString("id-ID")} tertarik, ${Number(summary.total_daftar || 0).toLocaleString("id-ID")} mendaftar, dan ${Number(summary.total_berkuliah || 0).toLocaleString("id-ID")} menjadi mahasiswa. Konversinya ${formatConversionRate(metrics.conversion_rate)}%.`;
  }

  return null;
}

function renderAssistantDemo() {
  const filterText =
    (currentChannel === "all" ? "Semua kanal" : channelLabel(currentChannel)) +
    " · " + getDateRangeLabel();

  app.innerHTML = `
    ${getDataNoticeMarkup()}

    <section class="page-title">
      <p>ASISTEN ANALISIS</p>
      <h1>Asisten AI Niskala</h1>
      <span>Tanyakan data perjalanan penerimaan mahasiswa berdasarkan filter yang dipilih.</span>
    </section>

    <section class="card chat-card">
      <div class="chat-head">
        <div>
          <h2>Asisten Penerimaan</h2>
          <p class="label">Data saat ini: ${filterText}</p>
        </div>
        <span class="chat-badge">AI</span>
      </div>

      <div class="chat-log" id="chatLog" aria-live="polite"></div>

      <div class="chat-suggest" id="chatSuggest">
        ${ASSISTANT_SUGGESTIONS.map(function (text) {
          return `<button type="button">${text}</button>`;
        }).join("")}
      </div>

      <form class="chat-form" id="chatForm" autocomplete="off">
        <label class="sr-only" for="chatInput">Tulis pertanyaan</label>
        <input
          id="chatInput"
          type="text"
          maxlength="500"
          placeholder="Tanyakan tentang data penerimaan..."
          required
        />
        <button class="auth-button" type="submit" id="chatSend">Kirim</button>
      </form>
    </section>
  `;

  const log = document.getElementById("chatLog");
  const form = document.getElementById("chatForm");
  const input = document.getElementById("chatInput");
  const sendButton = document.getElementById("chatSend");

  function paintMessages() {
    log.innerHTML = "";

    const messages = [
      {
        role: "bot",
        text: "Halo! Saya Asisten AI Niskala. Saya bisa membantu membaca data penerimaan yang sedang ditampilkan."
      },
      ...assistantMessages
    ];

    messages.forEach(function (message) {
      const row = document.createElement("div");
      const bubble = document.createElement("div");

      row.className = "msg msg-" + message.role;
      bubble.className = "bubble";
      bubble.textContent = message.text;

      row.appendChild(bubble);
      log.appendChild(row);
    });

    log.scrollTop = log.scrollHeight;
  }

  async function askAssistant(question) {
    const cleanQuestion = question.trim();

    if (!cleanQuestion || sendButton.disabled) return;

    if (N8N_WEBHOOK_URL === "TEMPEL_URL_WEBHOOK_N8N_DI_SINI") {
      assistantMessages.push({
        role: "bot",
        text: "Asisten belum tersambung. Tempel URL Production Webhook n8n di js/main.js."
      });
      paintMessages();
      return;
    }

    assistantMessages.push({ role: "user", text: cleanQuestion });
    paintMessages();

    sendButton.disabled = true;
    input.disabled = true;
    sendButton.textContent = "Menunggu...";

    const localAnswer = getLocalAssistantAnswer(cleanQuestion);

    if (localAnswer) {
      assistantMessages.push({ role: "bot", text: localAnswer });
      sendButton.disabled = false;
      input.disabled = false;
      sendButton.textContent = "Kirim";
      paintMessages();
      input.focus();
      return;
    }

    const typing = document.createElement("div");
    typing.className = "msg msg-bot";
    typing.innerHTML = '<div class="bubble typing"><i></i><i></i><i></i></div>';
    log.appendChild(typing);
    log.scrollTop = log.scrollHeight;

    try {
      const metrics = getMetricsByRangeAndChannel(currentDateRange, currentChannel);

      const payload = {
        question: cleanQuestion,
        filter: {
          kanal: currentChannel === "all" ? "Semua kanal" : channelLabel(currentChannel),
          periode: getDateRangeLabel()
        },
        ringkasan: {
          tertarik: Number(metrics.summary.total_pengunjung || 0),
          mendaftar: Number(metrics.summary.total_daftar || 0),
          mengikutiTes: Number(metrics.summary.total_test || 0),
          daftarUlang: Number(metrics.summary.total_daftar_ulang || 0),
          menjadiMahasiswa: Number(metrics.summary.total_berkuliah || 0),
          tingkatKonversi: Number(metrics.conversion_rate || 0)
        },
        dataKanal: (metrics.sources || []).map(function (source) {
          return {
            kanal: channelLabel(source.name),
            tertarik: Number(source.pengunjung || 0),
            mendaftar: Number(source.daftar || 0),
            mengikutiTes: Number(source.test || 0),
            daftarUlang: Number(source.daftar_ulang || 0),
            menjadiMahasiswa: Number(source.berkuliah || 0),
            tingkatKonversi: Number(source.conversion_rate || 0)
          };
        })
      };

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(N8N_WEBHOOK_URL, {
  method: "POST",
  headers: { "Content-Type": "text/plain;charset=UTF-8" },
        body: JSON.stringify({
          ...payload,
          instruksi: "Jawab hanya berdasarkan data yang dikirim. Jika data tidak tersedia, katakan data tidak tersedia. Jangan membuat angka atau tanggal.",
          dataTerbaru: payload.dataKanal
        }),
        signal: controller.signal
      });
      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error("Webhook memberikan status " + response.status);
      }

      const result = await response.json();
      const answer = result.reply || result.answer || result.output;

      if (!answer) {
        throw new Error("Jawaban webhook tidak memiliki field reply.");
      }

      assistantMessages.push({ role: "bot", text: String(answer) });
    } catch (error) {
      console.error("Gagal menghubungi asisten n8n:", error);
      assistantMessages.push({
        role: "bot",
        text: localAnswer || "n8n belum merespons. Tidak ada jawaban yang dibuat karena data tidak cukup untuk menjawab pertanyaan ini."
      });
    } finally {
      sendButton.disabled = false;
      input.disabled = false;
      sendButton.textContent = "Kirim";
      paintMessages();
      input.focus();
    }
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    const question = input.value;
    input.value = "";
    askAssistant(question);
  });

  document.querySelectorAll("#chatSuggest button").forEach(function (button) {
    button.addEventListener("click", function () {
      askAssistant(button.textContent);
    });
  });

  paintMessages();
}
// Geser titik cahaya kartu mengikuti kursor
document.addEventListener("pointermove", function (event) {
  if (event.pointerType === "touch") return;

  const card = event.target.closest(
    ".summary-card, .channel-card, #app .card:not(.chat-card)"
  );

  if (!card) return;

  const bounds = card.getBoundingClientRect();
  card.style.setProperty("--mx", `${event.clientX - bounds.left}px`);
  card.style.setProperty("--my", `${event.clientY - bounds.top}px`);
});



const tiltPreview = document.getElementById("tiltPreview");

if (tiltPreview && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
  tiltPreview.addEventListener("pointermove", function (event) {
    const bounds = tiltPreview.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;

    tiltPreview.style.transform =
      `perspective(1100px) rotateX(${-y * 3}deg) rotateY(${x * 4}deg)`;
  });

  tiltPreview.addEventListener("pointerleave", function () {
    tiltPreview.style.transform = "";
  });
}

document.querySelectorAll(".auth-device-stage").forEach(function (stage) {
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  stage.addEventListener("pointermove", function (event) {
    const bounds = stage.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    stage.style.setProperty("--device-tilt-x", `${x * 3}deg`);
    stage.style.setProperty("--device-tilt-y", `${-y * 2}deg`);
  });

  stage.addEventListener("pointerleave", function () {
    stage.style.removeProperty("--device-tilt-x");
    stage.style.removeProperty("--device-tilt-y");
  });
});

document.querySelectorAll("[data-back-landing]").forEach((button) => {
  button.addEventListener("click", () => {
    showLandingPage();

  });
});

/* ================= INIT ================= */
window.addEventListener("load", async function () {
  try {
    const user = await getCurrentSupabaseUser();

    if (user) {
      await showDashboardPage();
      return;
    }
  } catch (error) {
    console.error("Gagal mengecek session Supabase:", error);
  }

  showLandingPage();
});
