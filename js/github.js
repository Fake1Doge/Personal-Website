const CACHE_PREFIX_REPOS = "fake1doge_repos_cache_v1_";
const CACHE_PREFIX_PROFILE = "fake1doge_profile_cache_v1_";

const LANG_COLORS = {
  Rust: "#dea584",
  Python: "#3572a5",
  JavaScript: "#f1e05a",
  TypeScript: "#3178c6",
  PHP: "#8b94d6",
  HTML: "#e34c26",
  CSS: "#663399",
  Shell: "#89e051",
  C: "#a8b9cc",
  "C++": "#f34b7d",
  Go: "#00add8",
  Java: "#b07219",
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeHttpUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function readCache(key, maxAgeMs) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.timestamp !== "number" || !("data" in parsed)) {
      return null;
    }
    if (Date.now() - parsed.timestamp > maxAgeMs) return null;
    return parsed;
  } catch {
    return null;
  }
}

function readStaleCache(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !("data" in parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({ timestamp: Date.now(), data })
    );
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000, headers = {}) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers,
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    window.clearTimeout(timer);
  }
}

function parseRepoTime(repo) {
  const raw = repo?.pushed_at || repo?.updated_at || "";
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

function formatDateLabel(repo) {
  const raw = repo?.pushed_at || repo?.updated_at || "";
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return "—";

  const diffMs = Date.now() - ms;
  if (diffMs >= 0 && diffMs < 60_000) return "Just now";
  if (diffMs >= 0 && diffMs < 3_600_000) {
    return `${Math.floor(diffMs / 60_000)}m ago`;
  }
  if (diffMs >= 0 && diffMs < 86_400_000) {
    return `${Math.floor(diffMs / 3_600_000)}h ago`;
  }
  if (diffMs >= 0 && diffMs < 30 * 86_400_000) {
    return `${Math.floor(diffMs / 86_400_000)}d ago`;
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(ms));
}

function formatSnapshotDate(iso) {
  const ms = Date.parse(iso || "");
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toISOString().slice(0, 10);
}

function normalizeRepo(raw, username) {
  const fallbackUrl = `https://github.com/${encodeURIComponent(username)}`;
  return {
    name: String(raw?.name || ""),
    description: typeof raw?.description === "string" ? raw.description : null,
    language: typeof raw?.language === "string" && raw.language.trim()
      ? raw.language.trim()
      : null,
    html_url: safeHttpUrl(raw?.html_url) || fallbackUrl,
    homepage: safeHttpUrl(raw?.homepage),
    stargazers_count: Number(raw?.stargazers_count) || 0,
    forks_count: Number(raw?.forks_count) || 0,
    fork: Boolean(raw?.fork),
    archived: Boolean(raw?.archived),
    topics: Array.isArray(raw?.topics)
      ? raw.topics.map((t) => String(t)).filter(Boolean)
      : [],
    pushed_at: raw?.pushed_at || null,
    updated_at: raw?.updated_at || null,
  };
}

function bindScrollIsolation(listEl) {
  if (!listEl) return;

  listEl.addEventListener(
    "wheel",
    (event) => {
      const deltaY = event.deltaY;
      const canScrollList = listEl.scrollHeight > listEl.clientHeight + 1;
      const atTop = listEl.scrollTop <= 0;
      const atBottom =
        listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 1;

      if (
        !canScrollList ||
        (deltaY < 0 && atTop) ||
        (deltaY > 0 && atBottom)
      ) {
        event.preventDefault();
      }
    },
    { passive: false }
  );

  let touchStartY = 0;

  listEl.addEventListener(
    "touchstart",
    (event) => {
      if (event.touches.length === 1) {
        touchStartY = event.touches[0].clientY;
      }
    },
    { passive: true }
  );

  listEl.addEventListener(
    "touchmove",
    (event) => {
      if (event.touches.length !== 1) return;

      const currentY = event.touches[0].clientY;
      const dy = touchStartY - currentY;
      const canScrollList = listEl.scrollHeight > listEl.clientHeight + 1;
      const atTop = listEl.scrollTop <= 0;
      const atBottom =
        listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 1;

      if (!canScrollList || (dy < 0 && atTop) || (dy > 0 && atBottom)) {
        event.preventDefault();
      }
      event.stopPropagation();
    },
    { passive: false }
  );
}

export function initGitHubRepos(config = {}) {
  const username = String(config.githubUsername || "Fake1Doge").trim();
  const repoConfig = {
    excludeForks: true,
    excludeArchived: true,
    featuredNames: [],
    hiddenNames: [],
    cacheMinutes: 10,
    fallbackJsonPath: "./data/repos.json",
    ...(config.repos || {}),
  };

  const cacheTtlMs = Math.max(1, Number(repoConfig.cacheMinutes) || 10) * 60_000;
  const reposCacheKey = `${CACHE_PREFIX_REPOS}${username.toLowerCase()}`;
  const profileCacheKey = `${CACHE_PREFIX_PROFILE}${username.toLowerCase()}`;
  const hiddenSet = new Set(
    (repoConfig.hiddenNames || []).map((name) => String(name).toLowerCase())
  );
  const featuredRank = new Map(
    (repoConfig.featuredNames || []).map((name, idx) => [
      String(name).toLowerCase(),
      idx,
    ])
  );

  const syncBadgeEl = document.getElementById("repos-sync-badge");
  const refreshBtnEl = document.getElementById("repos-refresh-btn");
  const searchInputEl = document.getElementById("repos-search");
  const filtersEl = document.getElementById("repos-filters");
  const listEl = document.getElementById("repos-list");
  const countLabelEl = document.getElementById("repos-count-label");
  const profileLinkEl = document.getElementById("repos-profile-link");
  const sortButtons = Array.from(document.querySelectorAll(".sort-btn"));

  const statReposEl = document.getElementById("stat-repos");
  const statStarsEl = document.getElementById("stat-stars");
  const statFollowersEl = document.getElementById("stat-followers");

  if (profileLinkEl) {
    profileLinkEl.href = `https://github.com/${encodeURIComponent(username)}`;
  }

  let visibleRepos = [];
  let profile = null;
  let activeLang = "All";
  let activeSort = "updated";
  let searchQuery = "";
  let isLoading = false;

  function setSyncBadge(text, mode) {
    if (!syncBadgeEl) return;
    syncBadgeEl.textContent = text;
    syncBadgeEl.classList.remove("is-live", "is-fallback");
    if (mode === "live") syncBadgeEl.classList.add("is-live");
    if (mode === "fallback") syncBadgeEl.classList.add("is-fallback");
  }

  function setRefreshing(active) {
    isLoading = active;
    if (!refreshBtnEl) return;
    refreshBtnEl.classList.toggle("is-spinning", active);
    refreshBtnEl.disabled = active;
    refreshBtnEl.setAttribute("aria-busy", String(active));
  }

  function updateStats() {
    const totalStars = visibleRepos.reduce(
      (sum, repo) => sum + (Number(repo.stargazers_count) || 0),
      0
    );
    const repoCount =
      typeof profile?.public_repos === "number"
        ? profile.public_repos
        : visibleRepos.length;
    const followersCount =
      typeof profile?.followers === "number" ? profile.followers : null;

    if (statReposEl) statReposEl.textContent = String(repoCount);
    if (statStarsEl) statStarsEl.textContent = String(totalStars);
    if (statFollowersEl) {
      statFollowersEl.textContent =
        followersCount === null ? "—" : String(followersCount);
    }
  }

  function updateSortButtons() {
    for (const btn of sortButtons) {
      const sortValue = btn.dataset.sort || "updated";
      const isActive = sortValue === activeSort;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    }
  }

  function updateFilterButtons() {
    if (!filtersEl) return;
    const pills = filtersEl.querySelectorAll(".filter-pill");
    for (const pill of pills) {
      const langValue = pill.dataset.lang || "All";
      const isActive = langValue === activeLang;
      pill.classList.toggle("active", isActive);
      pill.setAttribute("aria-pressed", String(isActive));
    }
  }

  function renderFilterPills() {
    if (!filtersEl) return;
    const langs = Array.from(
      new Set(
        visibleRepos
          .map((repo) => repo.language)
          .filter((lang) => Boolean(lang))
      )
    ).sort((a, b) => a.localeCompare(b));

    if (activeLang !== "All" && !langs.includes(activeLang)) {
      activeLang = "All";
    }

    const allOptions = ["All", ...langs];
    filtersEl.innerHTML = allOptions
      .map((lang) => {
        const isActive = lang === activeLang;
        const safeLang = escapeHtml(lang);
        return `<button type="button" class="filter-pill${isActive ? " active" : ""}" data-lang="${safeLang}" aria-pressed="${String(isActive)}">${safeLang}</button>`;
      })
      .join("");
  }

  function filterByConfig(rawRepos) {
    return rawRepos
      .map((repo) => normalizeRepo(repo, username))
      .filter((repo) => {
        if (!repo.name) return false;
        if (repoConfig.excludeForks && repo.fork) return false;
        if (repoConfig.excludeArchived && repo.archived) return false;
        if (hiddenSet.has(repo.name.toLowerCase())) return false;
        return true;
      });
  }

  function getFilteredAndSortedRepos() {
    const query = searchQuery.trim().toLowerCase();

    const filtered = visibleRepos.filter((repo) => {
      if (activeLang !== "All" && repo.language !== activeLang) {
        return false;
      }
      if (!query) return true;
      const haystack = [
        repo.name,
        repo.description || "",
        repo.language || "",
        ...repo.topics,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });

    filtered.sort((a, b) => {
      const aRank = featuredRank.has(a.name.toLowerCase())
        ? featuredRank.get(a.name.toLowerCase())
        : Number.POSITIVE_INFINITY;
      const bRank = featuredRank.has(b.name.toLowerCase())
        ? featuredRank.get(b.name.toLowerCase())
        : Number.POSITIVE_INFINITY;

      if (aRank !== bRank) return aRank - bRank;

      if (activeSort === "stars") {
        if (b.stargazers_count !== a.stargazers_count) {
          return b.stargazers_count - a.stargazers_count;
        }
        const timeDiff = parseRepoTime(b) - parseRepoTime(a);
        if (timeDiff !== 0) return timeDiff;
      } else {
        const timeDiff = parseRepoTime(b) - parseRepoTime(a);
        if (timeDiff !== 0) return timeDiff;
        if (b.stargazers_count !== a.stargazers_count) {
          return b.stargazers_count - a.stargazers_count;
        }
      }

      return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });

    return filtered;
  }

  function renderRepos() {
    if (!listEl) return;

    const items = getFilteredAndSortedRepos();
    if (countLabelEl) {
      countLabelEl.textContent =
        items.length === visibleRepos.length
          ? `${items.length} ${items.length === 1 ? "repository" : "repositories"}`
          : `Showing ${items.length} of ${visibleRepos.length}`;
    }

    if (items.length === 0) {
      listEl.innerHTML = `<div class="repos-empty">No repositories match the current filter.</div>`;
      return;
    }

    listEl.innerHTML = items
      .map((repo) => {
        const isFeatured = featuredRank.has(repo.name.toLowerCase());
        const safeName = escapeHtml(repo.name);
        const safeUrl = escapeHtml(repo.html_url);
        const safeDesc = repo.description
          ? `<p class="repo-desc">${escapeHtml(repo.description)}</p>`
          : "";

        const langColor = repo.language
          ? LANG_COLORS[repo.language] || "#4fd1c5"
          : null;
        const langHtml = repo.language
          ? `<span class="repo-lang"><span class="lang-dot" style="background:${escapeHtml(langColor)}"></span>${escapeHtml(repo.language)}</span>`
          : "";

        const featuredHtml = isFeatured
          ? `<span class="repo-badge">PINNED</span>`
          : "";

        const topicsHtml =
          repo.topics.length > 0
            ? `<div class="repo-topics">${repo.topics
                .slice(0, 4)
                .map((topic) => `<span class="repo-topic">${escapeHtml(topic)}</span>`)
                .join("")}</div>`
            : "";

        const safeHome = safeHttpUrl(repo.homepage);
        const homeHtml = safeHome
          ? `<a class="repo-link" href="${escapeHtml(safeHome)}" target="_blank" rel="noopener noreferrer">LIVE ↗</a>`
          : "";

        const dateLabel = escapeHtml(formatDateLabel(repo));
        const isoTitle = escapeHtml(
          (repo.pushed_at || repo.updated_at || "").slice(0, 10)
        );

        return `
          <article class="repo-item${isFeatured ? " is-featured" : ""}">
            <div class="repo-header">
              <a class="repo-name" href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeName}</a>
              ${featuredHtml}
            </div>
            ${safeDesc}
            ${topicsHtml}
            <div class="repo-meta">
              ${langHtml}
              <span class="repo-meta-item" aria-label="${repo.stargazers_count} stars">★ ${repo.stargazers_count}</span>
              <span class="repo-meta-item" aria-label="${repo.forks_count} forks">⑂ ${repo.forks_count}</span>
              <span class="repo-meta-item" title="${isoTitle}">${dateLabel}</span>
              ${homeHtml ? `<span class="repo-links">${homeHtml}</span>` : ""}
            </div>
          </article>
        `;
      })
      .join("");
  }

  function applyData(rawRepos, rawProfile, badgeText, badgeMode) {
    visibleRepos = filterByConfig(Array.isArray(rawRepos) ? rawRepos : []);
    profile = rawProfile && typeof rawProfile === "object" ? rawProfile : null;
    updateStats();
    renderFilterPills();
    updateSortButtons();
    renderRepos();
    setSyncBadge(badgeText, badgeMode);
  }

  async function loadFallback() {
    const data = await fetchJsonWithTimeout(
      repoConfig.fallbackJsonPath || "./data/repos.json",
      6000
    );
    const repos = Array.isArray(data) ? data : data?.repos || [];
    const fallbackProfile = Array.isArray(data) ? null : data?.profile || null;
    const snapDate = Array.isArray(data) ? "" : formatSnapshotDate(data?.generated_at);
    return { repos, profile: fallbackProfile, snapDate };
  }

  async function loadData({ force = false } = {}) {
    if (isLoading) return;

    if (!force) {
      const cachedRepos = readCache(reposCacheKey, cacheTtlMs);
      const cachedProfile = readCache(profileCacheKey, cacheTtlMs);
      if (cachedRepos && cachedProfile && Array.isArray(cachedRepos.data)) {
        const ageMin = Math.max(
          0,
          Math.floor((Date.now() - cachedRepos.timestamp) / 60_000)
        );
        applyData(
          cachedRepos.data,
          cachedProfile.data,
          ageMin === 0 ? "LIVE · CACHED" : `CACHED · ${ageMin}M AGO`,
          "live"
        );
        return;
      }
    }

    setRefreshing(true);
    setSyncBadge(force ? "SYNCING…" : "CONNECTING…", null);

    try {
      const apiHeaders = { Accept: "application/vnd.github+json" };
      const encodedUser = encodeURIComponent(username);
      const [reposResult, profileResult] = await Promise.allSettled([
        fetchJsonWithTimeout(
          `https://api.github.com/users/${encodedUser}/repos?sort=updated&per_page=100`,
          8000,
          apiHeaders
        ),
        fetchJsonWithTimeout(
          `https://api.github.com/users/${encodedUser}`,
          8000,
          apiHeaders
        ),
      ]);

      if (
        reposResult.status === "fulfilled" &&
        Array.isArray(reposResult.value)
      ) {
        const freshRepos = reposResult.value;
        writeCache(reposCacheKey, freshRepos);

        let freshProfile = null;
        if (
          profileResult.status === "fulfilled" &&
          profileResult.value &&
          typeof profileResult.value === "object"
        ) {
          freshProfile = {
            login: profileResult.value.login,
            public_repos: profileResult.value.public_repos,
            followers: profileResult.value.followers,
            html_url: profileResult.value.html_url,
          };
          writeCache(profileCacheKey, freshProfile);
        } else {
          freshProfile = readStaleCache(profileCacheKey)?.data || null;
        }

        applyData(freshRepos, freshProfile, "LIVE · GITHUB", "live");
        return;
      }

      throw new Error("GitHub repositories request failed");
    } catch {
      try {
        const fallback = await loadFallback();
        const badge = fallback.snapDate
          ? `SNAPSHOT · ${fallback.snapDate}`
          : "SNAPSHOT · OFFLINE";
        applyData(fallback.repos, fallback.profile, badge, "fallback");
      } catch {
        const staleRepos = readStaleCache(reposCacheKey);
        const staleProfile = readStaleCache(profileCacheKey);
        if (staleRepos && Array.isArray(staleRepos.data)) {
          applyData(
            staleRepos.data,
            staleProfile?.data || null,
            "STALE · CACHE",
            "fallback"
          );
        } else {
          setSyncBadge("FEED UNAVAILABLE", "fallback");
          if (listEl) {
            listEl.innerHTML = `<div class="repos-error">Unable to reach GitHub right now. Try refreshing or visit GitHub directly.</div>`;
          }
          if (countLabelEl) countLabelEl.textContent = "Offline";
        }
      }
    } finally {
      setRefreshing(false);
    }
  }

  searchInputEl?.addEventListener("input", (event) => {
    searchQuery = event.target.value || "";
    renderRepos();
  });

  filtersEl?.addEventListener("click", (event) => {
    const pill = event.target.closest(".filter-pill");
    if (!pill || !filtersEl.contains(pill)) return;
    activeLang = pill.dataset.lang || "All";
    updateFilterButtons();
    renderRepos();
  });

  for (const btn of sortButtons) {
    btn.addEventListener("click", () => {
      activeSort = btn.dataset.sort || "updated";
      updateSortButtons();
      renderRepos();
    });
  }

  refreshBtnEl?.addEventListener("click", () => {
    loadData({ force: true });
  });

  bindScrollIsolation(listEl);
  updateSortButtons();
  loadData({ force: false });

  return {
    refresh: () => loadData({ force: true }),
  };
}
