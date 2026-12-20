/**
 * 端末全問からカテゴリ一覧と今日の A/B を作る
 * @param {Array} items
 * @param {string} todayYmd
 * @returns {{categories: Array, today_ymd: string, today_item_count: number, today_ans_count: number}}
 */
function buildCategoriesAndTodayStatsFromItems(items, todayYmd) {
  var today = todayYmd || getTodayYmdLocal();
  var categoryMap = {};
  var categoriesList = [];
  var todayItemCount = 0;
  var todayAnsCount = 0;
  (items || []).forEach(function(item) {
    if (!item) return;
    var categoryNo = item.category_no != null ? String(item.category_no) : '';
    var categoryName = item.category != null ? String(item.category) : categoryNo;
    if (!categoryNo) return;
    var retryNum = Number(item.retry_count);
    var totalNum = Number(item.total_study_count);
    var dailyNum = Number(item.daily_study_count);
    if (isNaN(retryNum) || retryNum < 0) retryNum = 0;
    if (isNaN(totalNum) || totalNum < 0) totalNum = 0;
    if (isNaN(dailyNum) || dailyNum < 0) dailyNum = 0;
    var lastDateYmd = item.last_date ? String(item.last_date) : '';
    if (lastDateYmd && lastDateYmd.substring(0, 10) === today) {
      todayItemCount += 1;
      todayAnsCount += (dailyNum < 1) ? 1 : dailyNum;
    }
    if (!categoryMap[categoryNo]) {
      categoryMap[categoryNo] = {
        name: categoryName,
        order: getCategoryOrderSortValue(item),
        count: 0,
        hasEmptyLastDate: false,
        latestLastDate: '',
        maxRetryCount: retryNum,
        minTotalStudyCount: totalNum
      };
      categoriesList.push({ no: categoryNo });
    } else {
      if (!categoryMap[categoryNo].name && categoryName) {
        categoryMap[categoryNo].name = categoryName;
      }
      var itemOrder = getCategoryOrderSortValue(item);
      if (itemOrder < categoryMap[categoryNo].order) {
        categoryMap[categoryNo].order = itemOrder;
      }
      if (retryNum > categoryMap[categoryNo].maxRetryCount) {
        categoryMap[categoryNo].maxRetryCount = retryNum;
      }
      if (totalNum < categoryMap[categoryNo].minTotalStudyCount) {
        categoryMap[categoryNo].minTotalStudyCount = totalNum;
      }
    }
    categoryMap[categoryNo].count += 1;
    if (!lastDateYmd) {
      categoryMap[categoryNo].hasEmptyLastDate = true;
    } else if (!categoryMap[categoryNo].hasEmptyLastDate) {
      if (!categoryMap[categoryNo].latestLastDate || lastDateYmd > categoryMap[categoryNo].latestLastDate) {
        categoryMap[categoryNo].latestLastDate = lastDateYmd;
      }
    }
  });
  var out = [];
  for (var i = 0; i < categoriesList.length; i++) {
    var no = categoriesList[i].no;
    var info = categoryMap[no];
    out.push({
      no: no,
      name: info.name,
      order: info.order,
      count: info.count,
      last_date: info.hasEmptyLastDate ? '' : (info.latestLastDate || ''),
      max_retry_count: info.maxRetryCount,
      min_total_study_count: info.minTotalStudyCount
    });
  }
  out.sort(function(a, b) {
    var oa = getCategoryOrderSortValue(a);
    var ob = getCategoryOrderSortValue(b);
    if (oa !== ob) {
      return oa - ob;
    }
    return getCategoryNoSortValue(a.no) - getCategoryNoSortValue(b.no);
  });
  return {
    categories: out,
    today_ymd: today,
    today_item_count: todayItemCount,
    today_ans_count: todayAnsCount
  };
}

function getMemoryAllStudyItems() {
  if (localStudy.items && localStudy.items.length) {
    return localStudy.items;
  }
  var bundle = readLocalStudyBundle();
  localStudy.items = (bundle && bundle.items) ? bundle.items : [];
  return localStudy.items;
}

function setMemoryAllStudyItems(items) {
  localStudy.items = items || [];
}

/**
 * カテゴリ内の出題順。No 昇順、同値は ID 昇順。シートの行位置には依存しない
 * @param {Object} a
 * @param {Object} b
 * @returns {number}
 */
function compareCategoryItemsByNo_(a, b) {
  var na = Number(a && a.no);
  var nb = Number(b && b.no);
  if (isNaN(na)) na = 0;
  if (isNaN(nb)) nb = 0;
  if (na !== nb) {
    return na - nb;
  }
  var ia = Number(a && a.id);
  var ib = Number(b && b.id);
  if (isNaN(ia)) ia = 0;
  if (isNaN(ib)) ib = 0;
  return ia - ib;
}

/**
 * @param {Array} items
 * @returns {Array}
 */
function sortCategoryItemsByNo_(items) {
  return (items || []).slice().sort(compareCategoryItemsByNo_);
}

function getItemsForCategoryFromLocal(categoryNo) {
  var key = String(categoryNo);
  var items = sortCategoryItemsByNo_(getMemoryAllStudyItems().filter(function(it) {
    return it && String(it.category_no) === key;
  }));
  if (typeof filterItemsForAudioDownloadMode === 'function') {
    return filterItemsForAudioDownloadMode(items);
  }
  return items;
}

function rebuildCategoryDataByNoFromItems(items) {
  categoryCatalog.byNo = {};
  (items || []).forEach(function(it) {
    if (!it || it.category_no == null || it.category_no === '') return;
    var key = String(it.category_no);
    if (!categoryCatalog.byNo[key]) {
      categoryCatalog.byNo[key] = [];
    }
    categoryCatalog.byNo[key].push(it);
  });
  Object.keys(categoryCatalog.byNo).forEach(function(key) {
    categoryCatalog.byNo[key] = sortCategoryItemsByNo_(categoryCatalog.byNo[key]);
  });
}

function recountTodayStudyStatsFromLocalItems() {
  var built = buildCategoriesAndTodayStatsFromItems(getMemoryAllStudyItems(), getTodayYmdLocal());
  applyTodayStudiedItemCount(built.today_item_count, built.today_ymd);
  applyTodayStudiedAnsCount(built.today_ans_count, built.today_ymd);
}

/**
 * 端末全問を画面へ反映（カテゴリ一覧・今日件数・List）
 * @param {Array} items
 * @param {{preserveValue?: string, skipLearningArrays?: boolean, isBoot?: boolean}} [options]
 */
function applyStudyItemsToApp(items, options) {
  options = options || {};
  var skipLearningArrays = !!options.skipLearningArrays;
  setMemoryAllStudyItems(items || []);
  rebuildCategoryDataByNoFromItems(items || []);
  var built = buildCategoriesAndTodayStatsFromItems(items || [], getTodayYmdLocal());
  categoryCatalog.list = built.categories;
  categoryCatalog.ready = true;
  applyTodayStudiedItemCount(built.today_item_count, built.today_ymd);
  applyTodayStudiedAnsCount(built.today_ans_count, built.today_ymd);
  reconcileVisibleCategorySetting();

  var select = dom.categorySelect;
  var preserveValue = options.preserveValue != null && options.preserveValue !== ''
    ? String(options.preserveValue)
    : ((select && select.value) || (categoryCatalog.no != null ? String(categoryCatalog.no) : ''));
  if (select) {
    var valueToRestore = preserveValue || '';
    var keepStartupSelection = !!options.isBoot &&
      typeof isStartupCategorySelectable_ === 'function' &&
      isStartupCategorySelectable_(valueToRestore);
    if (valueToRestore && !isCategoryNoVisible(valueToRestore) && !keepStartupSelection) {
      valueToRestore = '';
      if (!skipLearningArrays && !isDurationQuestionMethod() && !isLastDateQuestionMethod()) {
        categoryCatalog.no = null;
        categoryCatalog.items = [];
        questionList.selected = [];
        resetListDisplay();
      }
    }
    if (!skipLearningArrays && !isDurationQuestionMethod() && !isLastDateQuestionMethod() &&
        !(typeof isCategoryCycleQuestionMethod === 'function' && isCategoryCycleQuestionMethod()) &&
        !valueToRestore) {
      valueToRestore = resolveStartupCategoryNo();
    }
    select.disabled = false;
    populateCategorySelectOptions(select, valueToRestore);
  }
  if (!skipLearningArrays && !isDurationQuestionMethod() && !isLastDateQuestionMethod() &&
      !(typeof isCategoryCycleQuestionMethod === 'function' && isCategoryCycleQuestionMethod()) &&
      valueToRestore && (categoryCatalog.no == null || categoryCatalog.no === '')) {
    categoryCatalog.no = valueToRestore;
  }
  var learningSelectContainer = dom.learningCategorySelectContainer;
  if (learningSelectContainer && learningSelectContainer.style.display !== 'none' && studyEnd.done) {
    var learningSelectEl = dom.learningCategorySelect;
    var learningValueToRestore = '';
    if (learningSelectEl && learningSelectEl.value) {
      learningValueToRestore = String(learningSelectEl.value);
    } else if (categoryCatalog.no != null && categoryCatalog.no !== '') {
      learningValueToRestore = String(categoryCatalog.no);
    }
    if (learningValueToRestore && !isCategoryNoVisible(learningValueToRestore)) {
      learningValueToRestore = (categoryCatalog.no != null && isCategoryNoVisible(categoryCatalog.no))
        ? String(categoryCatalog.no)
        : '';
    }
    populateCategorySelectOptions(learningSelectEl, learningValueToRestore);
  }

  if (!skipLearningArrays) {
    if (isDurationQuestionMethod()) {
      applyQuestionMethodModeUi();
      durationMode.sortedItems = filterItemsByVisibleCategories((items || []).slice());
      sortItemsForDurationMode(durationMode.sortedItems);
      if (!isActiveLearningSession()) {
        durationMode.pageIndex = 0;
        applyDurationModePageToList();
      }
    } else if (isLastDateQuestionMethod()) {
      applyQuestionMethodModeUi();
      lastDateMode.allItems = filterItemsByVisibleCategories((items || []).slice());
      sortItemsForLastDatePriorityMode(lastDateMode.allItems);
      if (!isActiveLearningSession()) {
        regenerateLastDateModeList();
      }
    } else if (typeof isCategoryCycleQuestionMethod === 'function' && isCategoryCycleQuestionMethod()) {
      applyQuestionMethodModeUi();
      if (!isActiveLearningSession() && typeof refreshCycleModeHomeList === 'function') {
        refreshCycleModeHomeList({ forceRedecide: false });
      }
    } else if (categoryCatalog.no != null && categoryCatalog.no !== '') {
      var catItems = getItemsForCategoryFromLocal(categoryCatalog.no);
      if (isCategoryShuffleQuestionMethod() && categoryCatalog.items.length > 0) {
        categoryCatalog.items = mergeCategoryItemsPreserveOrder(categoryCatalog.items, catItems);
        displayList();
        syncCategoryLastDateFromList();
        updateListNavButtons();
        updateStartButtonEnabled();
      } else {
        applyLoadedCategoryData(categoryCatalog.no, catItems);
      }
    }
  } else if (studyEnd.done && categoryCatalog.no != null && categoryCatalog.no !== '') {
    var listItems = getItemsForCategoryFromLocal(categoryCatalog.no);
    categoryCatalog.items = mergeCategoryItemsPreserveOrder(categoryCatalog.items, listItems);
    displayList();
    syncCategoryLastDateFromList();
  }

  hideCategoryLoadingSpinner();
  updateListNavButtons();
  if (studyEnd.done) {
    if (studyEnd.browseStarted) {
      maintainCompletionScrollAtTop();
    } else {
      maintainCompletionScrollAtBottom();
    }
  }
  syncDailyStudyStatsDisplay();
  lastEffectiveVisibleCategoriesKey = getEffectiveVisibleCategoriesKey();
  // カテゴリ一覧が揃ったあとでセット完成マトリクスを再集計（起動直後の 0 誤表示防止）
  if (typeof refreshAudioIdbStats === 'function') {
    refreshAudioIdbStats();
  }
}

/**
 * 裏で世代だけ確認し、違えば全問1本で差し替える
 * @param {{preserveValue?: string, source?: string}} [options]
 */
function maybeRefreshStudyItemsFromGeneration(options) {
  options = options || {};
  if (dataGenerationCheckInFlight) {
    return;
  }
  dataGenerationCheckInFlight = true;
  fetchDataGeneration(function(err, gen) {
    dataGenerationCheckInFlight = false;
    if (err) {
      if (isGoogleAuthFailureMessage(String(err.message || err))) {
        showError(String(err.message || err));
      }
      return;
    }
    var local = readLocalStudyBundle();
    if (hasCompleteLocalStudyData(local) && Number(local.dataGeneration) === Number(gen)) {
      return;
    }
    fetchAllStudyItemsFromServer(function(fetchErr, items, meta) {
      if (fetchErr) {
        if (isGoogleAuthFailureMessage(String(fetchErr.message || fetchErr))) {
          showError(String(fetchErr.message || fetchErr));
        }
        return;
      }
      if ((meta && meta.droppedStale) || !items || !items.length) {
        return;
      }
      var nextGen = (meta && meta.dataGeneration != null) ? meta.dataGeneration : gen;
      writeLocalStudyBundle(items || [], nextGen);
      applyStudyItemsToApp(items || [], {
        preserveValue: options.preserveValue,
        skipLearningArrays: isActiveLearningSession()
      });
    });
  });
}

function fetchDataGeneration(onDone) {
  var params = new URLSearchParams();
  params.append('action', 'getDataGeneration');
  appendAuthParams(params);
  params.append('referer', window.location.origin || '');
  postGasJson(params)
    .then(function(data) {
      if (!data || !data.success) {
        throw new Error((data && data.error) || '世代の取得に失敗しました');
      }
      if (typeof onDone === 'function') {
        onDone(null, data.dataGeneration);
      }
    })
    .catch(function(error) {
      if (typeof onDone === 'function') {
        onDone(error, null);
      }
    });
}

// カテゴリ一覧を読み込む（端末全問から。通信は世代確認のみ）
// options.preserveValue: 再取得後に選択を復元する値
// options.quiet: 読み込み中表示を出さず、裏で更新する（HOME復帰時など）
function loadCategories(options) {
  options = options || {};
  var preserveValue = options.preserveValue != null && options.preserveValue !== ''
    ? String(options.preserveValue)
    : null;
  if (!googleAuth.email) {
    try {
      googleAuth.email = localStorage.getItem('userEmail');
    } catch (e) {
      googleAuth.email = googleAuth.email || null;
    }
  }
  if (!googleAuth.email) {
    showError('メールアドレスが設定されていません。');
    checkUserEmail();
    return;
  }
  var items = getMemoryAllStudyItems();
  if (items.length) {
    applyStudyItemsToApp(items, {
      preserveValue: preserveValue,
      skipLearningArrays: isActiveLearningSession() || !!options.quiet
    });
    hideCategoryLoadingSpinner();
    if (!options.quiet && hasUsableAuth() && !isPageLoadingVisible()) {
        setAppAuthUiLocked(false);
      }
  }
  maybeRefreshStudyItemsFromGeneration({
    preserveValue: preserveValue,
    source: options.quiet ? 'home' : 'loadCategories'
    });
}

/**
 * カテゴリ名が END（選択不可の区切り）か
 * @param {Object} cat
 * @returns {boolean}
 */
function isEndCategory(cat) {
  if (!cat || cat.name == null) {
    return false;
  }
  var visible = (typeof categoryVisibleName_ === 'function')
    ? categoryVisibleName_(cat.name)
    : String(cat.name).trim();
  return visible === 'END';
}

/**
 * 表示カテゴリ設定の localStorage キー（メール単位）
 * @returns {string}
 */
/**
 * HOMEで最後に選んだカテゴリ（メール単位。Settings 同期あり）
 * @returns {string}
 */
function getLastHomeCategoryStorageKey_() {
  var email = googleAuth.email || '';
  try {
    if (!email) {
      email = localStorage.getItem('userEmail') || '';
    }
  } catch (e) {
    email = '';
  }
  return 'lastHomeCategoryNo:' + String(email);
}

/**
 * カテゴリ毎の続き位置（この ID の次から START）
 * @returns {string}
 */
function getResumeAfterIdStorageKey_() {
  var email = googleAuth.email || '';
  try {
    if (!email) {
      email = localStorage.getItem('userEmail') || '';
    }
  } catch (e) {
    email = '';
  }
  return 'practiceResumeAfterId:' + String(email);
}

/**
 * カテゴリ毎（ノーマル／シャッフル）で続き同期を使うか
 * @returns {boolean}
 */
function isCategoryResumeSyncMethod_() {
  if (typeof isCategoryCycleQuestionMethod === 'function' && isCategoryCycleQuestionMethod()) {
    return false;
  }
  if (typeof isDurationQuestionMethod === 'function' && isDurationQuestionMethod()) {
    return false;
  }
  if (typeof isLastDateQuestionMethod === 'function' && isLastDateQuestionMethod()) {
    return false;
  }
  var method = typeof getQuestionMethod === 'function' ? getQuestionMethod() : 'category';
  return method === 'category' || method === 'categoryShuffle';
}

/**
 * 保存中の resumeAfterId
 * @returns {string}
 */
function getSavedResumeAfterId() {
  try {
    return localStorage.getItem(getResumeAfterIdStorageKey_()) || '';
  } catch (e) {
    return '';
  }
}

/**
 * resumeAfterId を保存（空でクリア）。sync する場合は scheduleUserSettingsSync
 * @param {string|number|null} id
 * @param {{sync?: boolean}} [options]
 */
function saveResumeAfterId(id, options) {
  options = options || {};
  try {
    if (id == null || id === '') {
      localStorage.removeItem(getResumeAfterIdStorageKey_());
    } else {
      localStorage.setItem(getResumeAfterIdStorageKey_(), String(id));
    }
  } catch (e) {
    // ignore
  }
  if (options.sync !== false && typeof scheduleUserSettingsSync === 'function') {
    scheduleUserSettingsSync();
  }
}

/**
 * カテゴリ毎の HOME 選択を覚える
 * @param {string|number} no
 * @param {{sync?: boolean, clearResumeOnChange?: boolean}} [options]
 */
function saveLastHomeCategoryNo(no, options) {
  options = options || {};
  if (no == null || no === '') {
    return;
  }
  if (isDurationQuestionMethod() || isLastDateQuestionMethod()) {
    return;
  }
  if (typeof isCategoryCycleQuestionMethod === 'function' && isCategoryCycleQuestionMethod()) {
    return;
  }
  if (!isCategoryNoVisible(no)) {
    return;
  }
  var prev = '';
  try {
    prev = localStorage.getItem(getLastHomeCategoryStorageKey_()) || '';
  } catch (e0) {
    prev = '';
  }
  try {
    localStorage.setItem(getLastHomeCategoryStorageKey_(), String(no));
  } catch (e) {
    // ignore
  }
  if (options.clearResumeOnChange !== false && prev && String(prev) !== String(no)) {
    saveResumeAfterId(null, { sync: false });
  }
  if (options.sync !== false && typeof scheduleUserSettingsSync === 'function') {
    scheduleUserSettingsSync();
  }
}

/**
 * Settings 用の homeCategoryNo
 * @returns {string|null}
 */
function getHomeCategoryNoForSettings() {
  try {
    var saved = localStorage.getItem(getLastHomeCategoryStorageKey_()) || '';
    return saved ? String(saved) : null;
  } catch (e) {
    return null;
  }
}

/**
 * Settings 用の resumeAfterId
 * @returns {string|null}
 */
function getResumeAfterIdForSettings() {
  var id = getSavedResumeAfterId();
  return id ? String(id) : null;
}

/**
 * 起動時に選ぶカテゴリ。記録が使えるときはそれ、なければ表示中の先頭
 * @returns {string}
 */
function resolveStartupCategoryNo() {
  var saved = '';
  try {
    saved = localStorage.getItem(getLastHomeCategoryStorageKey_()) || '';
  } catch (e) {
    saved = '';
  }
  if (saved && isStartupCategorySelectable_(saved)) {
    return String(saved);
  }
  if (saved && isCategoryNoVisible(saved)) {
    var savedCat = findCategoryByNo(saved);
    if (savedCat && !isEndCategory(savedCat)) {
      return String(saved);
    }
  }
  var visible = getVisibleCategories();
  if (!visible.length) {
    return '';
  }
  return String(visible[0].no);
}

/**
 * 起動時に候補として保持できるカテゴリか
 * @param {string|number} no
 * @returns {boolean}
 */
function isStartupCategorySelectable_(no) {
  if (no == null || no === '') {
    return false;
  }
  var cat = findCategoryByNo(no);
  if (!cat || isEndCategory(cat)) {
    return false;
  }
  if (typeof isCategoryNoInVisiblePreference === 'function' &&
      !isCategoryNoInVisiblePreference(no)) {
    return false;
  }
  return true;
}

/**
 * resumeAfterId の次以降だけ残す（無ければ全件）
 * @param {Object[]} items
 * @returns {Object[]}
 */
function applyResumeAfterIdToStartItems_(items) {
  if (!items || !items.length || !isCategoryResumeSyncMethod_()) {
    return items || [];
  }
  var afterId = getSavedResumeAfterId();
  if (!afterId) {
    return items.slice();
  }
  var idx = -1;
  for (var i = 0; i < items.length; i++) {
    if (items[i] && String(items[i].id) === String(afterId)) {
      idx = i;
      break;
    }
  }
  if (idx < 0) {
    return items.slice();
  }
  if (idx >= items.length - 1) {
    // 末尾まで終わっている記録が残った場合は全問（完了保存漏れの保険）
    return items.slice();
  }
  return items.slice(idx + 1);
}

/**
 * カテゴリ完了時：次カテゴリ先頭を同期保存
 * @param {string|number} completedNo
 */
function saveResumeAfterCategoryComplete_(completedNo) {
  if (!isCategoryResumeSyncMethod_()) {
    return;
  }
  var nextNo = (typeof nextVisibleCategoryNoAfter === 'function')
    ? nextVisibleCategoryNoAfter(completedNo)
    : null;
  if (nextNo == null || nextNo === '') {
    nextNo = completedNo;
  }
  saveResumeAfterId(null, { sync: false });
  saveLastHomeCategoryNo(nextNo, { sync: false, clearResumeOnChange: false });
  if (typeof scheduleUserSettingsSync === 'function') {
    scheduleUserSettingsSync();
  }
}

function getVisibleCategoriesStorageKey() {
  var email = googleAuth.email || '';
  try {
    if (!email) {
      email = localStorage.getItem('userEmail') || '';
    }
  } catch (e) {
    email = '';
  }
  return 'visibleCategoryNos:' + String(email);
}

/**
 * 保存済みの表示カテゴリ番号配列を取得
 * @returns {string[]|null} 未設定時は null
 */
function getSavedVisibleCategoryNos() {
  try {
    var raw = localStorage.getItem(getVisibleCategoriesStorageKey());
    if (raw == null || raw === '') {
      return null;
    }
    var parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return null;
    }
    return parsed.map(function(no) {
      return String(no);
    });
  } catch (e) {
    return null;
  }
}

/**
 * 表示カテゴリ設定を保存
 * @param {string[]} nos
 */
function saveVisibleCategoryNos(nos) {
  try {
    localStorage.setItem(
      getVisibleCategoriesStorageKey(),
      JSON.stringify((nos || []).map(function(no) {
        return String(no);
      }))
    );
    scheduleUserSettingsSync();
  } catch (e) {
    console.warn('表示カテゴリ設定の保存に失敗しました。');
  }
}

/**
 * 表示カテゴリ設定を削除（未設定＝全表示）
 */
function clearVisibleCategorySetting() {
  try {
    localStorage.removeItem(getVisibleCategoriesStorageKey());
    scheduleUserSettingsSync();
  } catch (e) {
    // ignore
  }
}

/**
 * Category_No でカテゴリを探す
 * @param {string|number} no
 * @returns {Object|null}
 */
function findCategoryByNo(no) {
  if (no == null || no === '' || !categoryCatalog.list || !categoryCatalog.list.length) {
    return null;
  }
  var key = String(no);
  for (var i = 0; i < categoryCatalog.list.length; i++) {
    if (String(categoryCatalog.list[i].no) === key) {
      return categoryCatalog.list[i];
    }
  }
  return null;
}

/**
 * END 以外の設定対象カテゴリ（Category_Order 昇順）
 * @returns {Object[]}
 */
function getConfigurableCategories() {
  var list = (categoryCatalog.list || []).filter(function(cat) {
    return cat && !isEndCategory(cat);
  });
  list.sort(function(a, b) {
    var oa = getCategoryOrderSortValue(a);
    var ob = getCategoryOrderSortValue(b);
    if (oa !== ob) {
      return oa - ob;
    }
    return getCategoryNoSortValue(a.no) - getCategoryNoSortValue(b.no);
  });
  return list;
}

/**
 * 表示カテゴリの「希望」（localStorage）。IdB 完了は見ない
 * @param {string|number} no
 * @returns {boolean}
 */
function isCategoryNoInVisiblePreference(no) {
  if (no == null || no === '') {
    return false;
  }
  var cat = findCategoryByNo(no);
  if (cat && isEndCategory(cat)) {
    return false;
  }
  var saved = getSavedVisibleCategoryNos();
  if (saved === null) {
    // 未設定：END 以外は希望ON。カテゴリ一覧に無い番号は表示扱い（横断データの欠落対策）
    return !(cat && isEndCategory(cat));
  }
  return saved.indexOf(String(no)) >= 0;
}

/**
 * IdB 進捗が未完了か（target>0 かつ ready<source）
 * @param {{ready: number, target: number}|null|undefined} progress
 * @returns {boolean}
 */
function isCategoryIdbProgressIncomplete(progress) {
  return !!(progress && progress.target && progress.ready < progress.target);
}

/**
 * この端末でカテゴリ音声が IdB 完了しているか。
 * 一覧未取得時は true（起動直後に全部消えないようにする）
 * @param {string|number} no
 * @returns {boolean}
 */
function isCategoryIdbReadyForVisible(no) {
  if (!audioStock || !audioStock.idbInventoryReady) {
    return true;
  }
  if (typeof buildCategoryIdbProgressMap !== 'function') {
    return true;
  }
  var progress = buildCategoryIdbProgressMap()[String(no)];
  return !isCategoryIdbProgressIncomplete(progress);
}

/**
 * カテゴリ番号が表示対象か（希望ON。END は常に false）。
 * 音声ダウンロード ON：セット未完成でも一覧に出す（Start 前準備で埋める）
 * 音声ダウンロード OFF：希望ONかつ学習セット完成
 * @param {string|number} no
 * @returns {boolean}
 */
function isCategoryNoVisible(no) {
  if (!isCategoryNoInVisiblePreference(no)) {
    return false;
  }
  if (typeof isAudioDownloadEnabled === 'function' && !isAudioDownloadEnabled()) {
    // OFF起動直後はIdB棚卸し前の一時判定で未選択化しない
    if (!audioStock || !audioStock.idbInventoryReady) {
      return true;
    }
    if (typeof isCategoryLocalSetReadyForOffMode_ === 'function') {
      return isCategoryLocalSetReadyForOffMode_(no);
    }
    if (typeof countLocalReadyItemsInCategory === 'function') {
      return countLocalReadyItemsInCategory(no) > 0;
    }
  }
  return true;
}

/**
 * ドロップダウン／ナビ用の表示カテゴリ一覧（希望ON。OFF時は揃いありのみ）
 * @returns {Object[]}
 */
function getVisibleCategories() {
  return getConfigurableCategories().filter(function(cat) {
    return isCategoryNoVisible(cat.no);
  });
}

/**
 * 選択可能なカテゴリか（表示対象かつ END でない）
 * @param {Object} cat
 * @returns {boolean}
 */
function isCategorySelectable(cat) {
  return !!(cat && !isEndCategory(cat) && isCategoryNoVisible(cat.no));
}

/**
 * 保存済み希望をシート上のカテゴリと突合。有効 0 件なら未設定に戻す。
 * カテゴリ未反映時や IdB 完了状況では呼ばない／判定に使わない。
 * @returns {boolean} 未設定へリセットした場合 true
 */
function reconcileVisibleCategorySetting() {
  if (!categoryCatalog.ready) {
    return false;
  }
  var saved = getSavedVisibleCategoryNos();
  if (saved === null) {
    return false;
  }
  var configurable = getConfigurableCategories();
  var validSet = {};
  configurable.forEach(function(cat) {
    validSet[String(cat.no)] = true;
  });
  var valid = saved.filter(function(no) {
    return !!validSet[String(no)];
  });
  if (valid.length === 0) {
    clearVisibleCategorySetting();
    showError('表示できるカテゴリがありません。設定をリセットしました。');
    return true;
  }
  if (valid.length !== saved.length) {
    saveVisibleCategoryNos(valid);
  }
  return false;
}

/**
 * 横断モード用：表示カテゴリに属する問題だけ残す（OFF時はローカル揃いのみ）
 * @param {Array} items
 * @returns {Array}
 */
function filterItemsByVisibleCategories(items) {
  var filtered = (items || []).filter(function(it) {
    return it && isCategoryNoInVisiblePreference(it.category_no);
  });
  if (typeof filterItemsForAudioDownloadMode === 'function') {
    return filterItemsForAudioDownloadMode(filtered);
  }
  return filtered;
}

/**
 * HOME（初期画面）表示中か
 * @returns {boolean}
 */
function isHomeScreenActive() {
  var screen1 = dom.screen1;
  return !!(screen1 && screen1.classList.contains('active'));
}

/**
 * 表示カテゴリの全画面パネルを閉じる（未保存は破棄）
 */
function closeVisibleCategoriesOverlay() {
  var overlay = dom.visibleCategoriesOverlay;
  if (overlay) {
    overlay.style.display = 'none';
    overlay.setAttribute('aria-hidden', 'true');
  }
  hideVisibleCategoriesError();
}

/**
 * 互換名（閉じる処理）
 */
function closeVisibleCategoriesSubmenu() {
  closeVisibleCategoriesOverlay();
}

/**
 * 表示カテゴリの全画面パネルが開いているか
 * @returns {boolean}
 */
function isVisibleCategoriesOverlayOpen() {
  var overlay = dom.visibleCategoriesOverlay;
  return !!(overlay && overlay.style.display !== 'none');
}

/**
 * 表示カテゴリエラー文言を隠す
 */
function hideVisibleCategoriesError() {
  var el = dom.visibleCategoriesError;
  if (el) {
    el.style.display = 'none';
    el.textContent = '';
  }
}

/**
 * 表示カテゴリエラー文言を表示
 * @param {string} message
 */
function showVisibleCategoriesError(message) {
  var el = dom.visibleCategoriesError;
  if (el) {
    el.textContent = message || '';
    el.style.display = message ? 'block' : 'none';
  }
}

/**
 * 表示カテゴリ1行の音声状況 HTML（カテゴリ内 IdB／Drive）
 * @param {{ready: number, target: number, prepReady?: number, prepTarget?: number, setComplete?: boolean, titleReady: boolean|null, checking: boolean}|null|undefined} progress
 * @param {string|number} [categoryNo]
 * @returns {string}
 */
function formatVisibleCategoryAudioStatusHtml(progress, categoryNo) {
  var idbHtml;
  if (!progress || !audioStock.idbInventoryReady || progress.checking) {
    idbHtml = '<span class="is-wait">IdB 確認中</span>';
  } else {
    var ready = progress.prepReady != null ? progress.prepReady : progress.ready;
    var target = progress.prepTarget != null ? progress.prepTarget : progress.target;
    var complete = progress.setComplete === true ||
      (target > 0 && ready >= target);
    var kind = complete ? 'is-ok' : 'is-lack';
    idbHtml = '<span class="' + kind + '">IdB ' + (ready || 0) + '/' + (target || 0) + '</span>';
  }
  var driveHtml;
  var cat = (categoryNo != null && typeof findCategoryByNo === 'function')
    ? findCategoryByNo(categoryNo)
    : null;
  var drive = (typeof getCategoryDrivePrepProgressCounts_ === 'function')
    ? getCategoryDrivePrepProgressCounts_(cat || { no: categoryNo })
    : null;
  if (!drive || drive.disabled) {
    driveHtml = '<span class="is-lack">Drive —/—</span>';
  } else if (drive.checking) {
    driveHtml = '<span class="is-wait">Drive 確認中</span>';
  } else {
    var dKind = drive.setComplete ? 'is-ok' : 'is-lack';
    driveHtml = '<span class="' + dKind + '">Drive ' +
      (drive.ready || 0) + '/' + (drive.target || 0) + '</span>';
  }
  return '<span class="vc-cat-progress">カテゴリ内 ' + idbHtml + '　' + driveHtml + '</span>';
}

/**
 * 表示カテゴリ1行の IdB ラベルを同期（未完了でも選択可。Start 前準備で埋める）
 * @param {HTMLInputElement} input
 * @param {HTMLElement} idbEl
 * @param {string} catNo
 * @param {{ready: number, target: number, prepReady?: number, prepTarget?: number, setComplete?: boolean, titleReady: boolean|null, checking: boolean}|null|undefined} progress
 */
function syncVisibleCategoryRowIdbState(input, idbEl, catNo, progress) {
  if (!idbEl) {
    return;
  }
  var incomplete = !(progress && progress.setComplete === true) &&
    !!(progress && !progress.checking);
  if (progress && progress.checking) {
    incomplete = false;
  }
  idbEl.innerHTML = formatVisibleCategoryAudioStatusHtml(progress, catNo);
  var label = input && (input.closest ? input.closest('label') : input.parentNode);
  if (label && label.classList) {
    label.classList.toggle('is-idb-incomplete', incomplete);
  }
  if (input) {
    input.disabled = false;
  }
}

/**
 * 表示カテゴリ一覧の IdB ラベルと選択可否を更新する
 */
function updateVisibleCategoriesIdbLabels() {
  if (!isVisibleCategoriesOverlayOpen()) {
    return;
  }
  var container = dom.visibleCategoriesChecklist;
  if (!container || typeof buildCategoryIdbProgressMap !== 'function') {
    return;
  }
  var map = buildCategoryIdbProgressMap();
  var nodes = container.querySelectorAll('.visible-categories-check-idb');
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i];
    var no = el.getAttribute('data-category-no');
    var label = el.closest ? el.closest('label') : el.parentNode && el.parentNode.parentNode;
    var input = label ? label.querySelector('input[type="checkbox"]') : null;
    syncVisibleCategoryRowIdbState(input, el, no, map[String(no)]);
  }
  updateVisibleCategoriesCount();
}

var lastEffectiveVisibleCategoriesKey = null;
var refreshingVisibleCategoriesRuntimeUi = false;

/**
 * 実行時表示対象の指紋（Category_No をカンマ連結）
 * @returns {string}
 */
function getEffectiveVisibleCategoriesKey() {
  return getVisibleCategories().map(function(cat) {
    return String(cat.no);
  }).join(',');
}

/**
 * 実行時の表示対象（希望∩IdB完了）に合わせて TOP／横断 UI を更新する。
 * 希望設定のシート突合（reconcile）は行わない。
 */
function refreshVisibleCategoriesRuntimeUi() {
  if (refreshingVisibleCategoriesRuntimeUi) {
    return;
  }
  refreshingVisibleCategoriesRuntimeUi = true;
  try {
    var select = dom.categorySelect;
    var previousValue = select ? select.value : '';
    var stillVisible = previousValue && isCategoryNoVisible(previousValue);
    var startupFallbackNo = (!previousValue || !stillVisible) ? resolveStartupCategoryNo() : '';

    if (select) {
      populateCategorySelectOptions(select, stillVisible ? previousValue : startupFallbackNo);
    }

    if ((previousValue && !stillVisible) || (!previousValue && startupFallbackNo)) {
      categoryCatalog.no = null;
      categoryCatalog.items = [];
      questionList.selected = [];
      questionList.original = [];
      hideCategoryLoadingSpinner();
      if (!isDurationQuestionMethod() && !isLastDateQuestionMethod() &&
          !(typeof isCategoryCycleQuestionMethod === 'function' && isCategoryCycleQuestionMethod())) {
        var fallbackNo = startupFallbackNo || resolveStartupCategoryNo();
        if (fallbackNo && select) {
          categoryCatalog.no = fallbackNo;
          populateCategorySelectOptions(select, fallbackNo);
          loadCategoryData(fallbackNo);
        } else {
          resetListDisplay();
        }
      }
    }

    if (isDurationQuestionMethod()) {
      loadDurationModeData({ resetPage: true, resort: true, forceFetch: true, pageLoading: true });
    } else if (isLastDateQuestionMethod()) {
      loadLastDateModeData({ regenerate: true, forceFetch: true, pageLoading: true });
    } else if (typeof isCategoryCycleQuestionMethod === 'function' && isCategoryCycleQuestionMethod()) {
      if (typeof refreshCycleModeHomeList === 'function') {
        refreshCycleModeHomeList({ forceRedecide: true });
      }
    } else {
      updateListNavButtons();
    }
    syncDailyStudyStatsDisplay();
    lastEffectiveVisibleCategoriesKey = getEffectiveVisibleCategoriesKey();
    // 先読み対象集合は変わらないが、優先（表示カテゴリ希望ON）を組み直す
    if (typeof scheduleAudioPrefetch === 'function') {
      scheduleAudioPrefetch();
    }
  } finally {
    refreshingVisibleCategoriesRuntimeUi = false;
  }
}

/**
 * IdB 集計後：選択中カテゴリの HOME List を端末データから載せ直す
 * （集計前に OFF フィルタで空になった List を、指紋不変でも取り戻す）
 */
function reloadHomeCategoryListFromLocal_() {
  if (!isHomeScreenActive() || !categoryCatalog.ready) {
    return;
  }
  if (isDurationQuestionMethod()) {
    if (!isActiveLearningSession()) {
      durationMode.sortedItems = filterItemsByVisibleCategories(
        (typeof getMemoryAllStudyItems === 'function' ? getMemoryAllStudyItems() : []).slice()
      );
      sortItemsForDurationMode(durationMode.sortedItems);
      durationMode.pageIndex = 0;
      applyDurationModePageToList();
    }
    return;
  }
  if (isLastDateQuestionMethod()) {
    if (!isActiveLearningSession()) {
      lastDateMode.allItems = filterItemsByVisibleCategories(
        (typeof getMemoryAllStudyItems === 'function' ? getMemoryAllStudyItems() : []).slice()
      );
      sortItemsForLastDatePriorityMode(lastDateMode.allItems);
      regenerateLastDateModeList();
    }
    return;
  }
  if (typeof isCategoryCycleQuestionMethod === 'function' && isCategoryCycleQuestionMethod()) {
    if (!isActiveLearningSession() && typeof refreshCycleModeHomeList === 'function') {
      refreshCycleModeHomeList({ forceRedecide: false });
    }
    return;
  }
  if (categoryCatalog.no == null || categoryCatalog.no === '') {
    return;
  }
  if (!isCategoryNoVisible(categoryCatalog.no)) {
    refreshVisibleCategoriesRuntimeUi();
    return;
  }
  var catItems = getItemsForCategoryFromLocal(categoryCatalog.no);
  applyLoadedCategoryData(categoryCatalog.no, catItems);
}

/**
 * IdB 集計更新後：パネルの選択可否を更新し、実行時表示が変わったら HOME UI だけ同期する。
 * 希望設定のリセット（reconcile）はしない。
 */
function syncVisibleCategoriesAfterIdbChange() {
  updateVisibleCategoriesIdbLabels();
  if (typeof syncAudioStockStatusUi === 'function') {
    syncAudioStockStatusUi();
  }
  // 括弧内の音声取得済は IdB 更新で増えるため、実効キーが同じでも再表示する
  if (typeof updateDailyStudyStatsDisplay === 'function') {
    updateDailyStudyStatsDisplay();
  }
  if (!isHomeScreenActive() || !categoryCatalog.ready) {
    return;
  }
  if (getEffectiveVisibleCategoriesKey() !== lastEffectiveVisibleCategoriesKey) {
    refreshVisibleCategoriesRuntimeUi();
    return;
  }
  // 指紋が同じでも、空 List は載せ直す。行があるときは赤表示だけ更新してちらつきを防ぐ
  if (typeof homeListNeedsFullReload === 'function' && homeListNeedsFullReload()) {
    reloadHomeCategoryListFromLocal_();
    return;
  }
  if (typeof refreshHomeListQaAudioLackClasses === 'function') {
    refreshHomeListQaAudioLackClasses();
  }
}

/**
 * チェックリストを現在の保存状態（未設定＝全ON）で描画。IdB未完了は選択不可
 */
function renderVisibleCategoriesChecklist() {
  var container = dom.visibleCategoriesChecklist;
  if (!container) {
    return;
  }
  hideVisibleCategoriesError();
  container.innerHTML = '';
  var list = getConfigurableCategories();
  if (list.length === 0) {
    container.innerHTML = '<div class="visible-categories-check-item">カテゴリがありません</div>';
    updateVisibleCategoriesCount();
    return;
  }
  var idbMap = (typeof buildCategoryIdbProgressMap === 'function')
    ? buildCategoryIdbProgressMap()
    : {};
  list.forEach(function(cat) {
    var catNo = String(cat.no);
    var progress = idbMap[catNo];
    var incomplete = isCategoryIdbProgressIncomplete(progress);
    var label = document.createElement('label');
    label.className = 'visible-categories-check-item';
    if (incomplete) {
      label.classList.add('is-idb-incomplete');
    }
    var input = document.createElement('input');
    input.type = 'checkbox';
    input.value = catNo;
    input.checked = isCategoryNoInVisiblePreference(cat.no);
    input.addEventListener('change', function() {
      updateVisibleCategoriesCount();
    });
    var text = document.createElement('span');
    text.className = 'visible-categories-check-text';
    var main = document.createElement('span');
    main.className = 'visible-categories-check-main';
    // 表示カテゴリパネルのみ：日付・回数を「：」の次行へ（HOMEのCategory文言は変えない）
    main.textContent = String(formatCategoryOptionText(cat) || '').replace('：', '：\n');
    var idb = document.createElement('span');
    idb.className = 'visible-categories-check-idb';
    idb.setAttribute('data-category-no', catNo);
    idb.innerHTML = formatVisibleCategoryAudioStatusHtml(progress, catNo);
    text.appendChild(main);
    text.appendChild(idb);
    label.appendChild(input);
    label.appendChild(text);
    container.appendChild(label);
  });
  updateVisibleCategoriesCount();
}

/**
 * 表示カテゴリの選択件数（選択 / 全件）を更新
 */
function updateVisibleCategoriesCount() {
  var countEl = dom.visibleCategoriesCount;
  var container = dom.visibleCategoriesChecklist;
  if (!countEl) {
    return;
  }
  if (!container) {
    countEl.textContent = '0 / 0';
    return;
  }
  var inputs = container.querySelectorAll('input[type="checkbox"]');
  var total = inputs.length;
  var selected = 0;
  for (var i = 0; i < inputs.length; i++) {
    if (inputs[i].checked) {
      selected++;
    }
  }
  countEl.textContent = selected + ' / ' + total;
}

/**
 * チェックリストから選択中番号を取得
 * @returns {string[]}
 */
function getCheckedVisibleCategoryNosFromUi() {
  var container = dom.visibleCategoriesChecklist;
  if (!container) {
    return [];
  }
  var nos = [];
  var inputs = container.querySelectorAll('input[type="checkbox"]');
  for (var i = 0; i < inputs.length; i++) {
    if (inputs[i].checked) {
      nos.push(String(inputs[i].value));
    }
  }
  return nos;
}

/**
 * チェックリストの全選択／全解除
 * @param {boolean} checked
 */
function setAllVisibleCategoryChecks(checked) {
  var container = dom.visibleCategoriesChecklist;
  if (!container) {
    return;
  }
  hideVisibleCategoriesError();
  var inputs = container.querySelectorAll('input[type="checkbox"]');
  for (var i = 0; i < inputs.length; i++) {
    inputs[i].checked = !!checked;
  }
  updateVisibleCategoriesCount();
}

/**
 * 学習回数（分母＝min TotalStudyCount）が maxInclusive 以下のカテゴリだけ選択
 * @param {number} maxInclusive
 */
function setVisibleCategoryChecksByMinTotalStudyCount(maxInclusive) {
  var container = dom.visibleCategoriesChecklist;
  if (!container) {
    return;
  }
  hideVisibleCategoriesError();
  var limit = Number(maxInclusive);
  if (isNaN(limit)) {
    return;
  }
  var inputs = container.querySelectorAll('input[type="checkbox"]');
  for (var i = 0; i < inputs.length; i++) {
    var input = inputs[i];
    var cat = (typeof findCategoryByNo === 'function')
      ? findCategoryByNo(input.value)
      : null;
    var minTotal = cat
      ? getRetryCountNumber(cat.min_total_study_count)
      : 0;
    input.checked = minTotal <= limit;
  }
  updateVisibleCategoriesCount();
}

/**
 * 表示カテゴリの全画面パネルを開く（HOME 時のみ）
 */
function openVisibleCategoriesOverlay() {
  if (!isHomeScreenActive()) {
    return;
  }
  closeSideMenu();
  renderVisibleCategoriesChecklist();
  var overlay = dom.visibleCategoriesOverlay;
  if (overlay) {
    overlay.style.display = 'flex';
    overlay.setAttribute('aria-hidden', 'false');
  }
  if (typeof refreshAudioIdbStats === 'function') {
    refreshAudioIdbStats();
  }
  if (typeof refreshDriveAudioCoverageThrottled_ === 'function') {
    refreshDriveAudioCoverageThrottled_();
  }
}

/**
 * 互換名（開閉。開いていれば閉じ、閉じていれば開く）
 */
function toggleVisibleCategoriesSubmenu() {
  if (isVisibleCategoriesOverlayOpen()) {
    closeVisibleCategoriesOverlay();
    return;
  }
  openVisibleCategoriesOverlay();
}

/**
 * 表示カテゴリの希望変更・全問反映後の反映（シート突合＋実行時 UI）
 */
function applyVisibleCategoriesChange() {
  reconcileVisibleCategorySetting();
  refreshVisibleCategoriesRuntimeUi();
}

/**
 * 表示カテゴリ設定を保存ボタン処理
 */
function saveVisibleCategoriesFromUi() {
  var checked = getCheckedVisibleCategoryNosFromUi();
  if (checked.length === 0) {
    showVisibleCategoriesError('一つ以上選択してください。');
    return;
  }
  saveVisibleCategoryNos(checked);
  hideVisibleCategoriesError();
  applyVisibleCategoriesChange();
  closeVisibleCategoriesOverlay();
}

/**
 * 指定インデックスから前後方向に、選択可能なカテゴリのインデックスを探す
 * @param {number} fromIndex
 * @param {number} direction -1=前 / 1=次
 * @returns {number} 見つからなければ -1
 */
function findSelectableCategoryIndex(fromIndex, direction) {
  if (!categoryCatalog.list || categoryCatalog.list.length === 0) {
    return -1;
  }
  var i = fromIndex + direction;
  while (i >= 0 && i < categoryCatalog.list.length) {
    if (isCategorySelectable(categoryCatalog.list[i])) {
      return i;
    }
    i += direction;
  }
  return -1;
}

/**
 * 次カテゴリ（前方のみ末尾→先頭へ周回。戻しは周回しない）
 * @param {number} fromIndex
 * @param {number} direction -1 | 1
 * @returns {number}
 */
function findSelectableCategoryIndexForwardWrap(fromIndex, direction) {
  var found = findSelectableCategoryIndex(fromIndex, direction);
  if (found >= 0 || direction <= 0) {
    return found;
  }
  return findSelectableCategoryIndex(-1, 1);
}

/**
 * 選択可能なカテゴリ数
 * @returns {number}
 */
function countSelectableCategories() {
  if (!categoryCatalog.list || categoryCatalog.list.length === 0) {
    return 0;
  }
  var n = 0;
  for (var i = 0; i < categoryCatalog.list.length; i++) {
    if (isCategorySelectable(categoryCatalog.list[i])) {
      n += 1;
    }
  }
  return n;
}

/**
 * カテゴリselectへ option を設定する（初期画面／学習完了時で共用）
 * @param {HTMLSelectElement} select
 * @param {string|number|null} selectedValue
 */
function populateCategorySelectOptions(select, selectedValue) {
  if (!select) return;
  var isHomeSelect = !!(dom.categorySelect && select === dom.categorySelect);
  var isLearningSelect = !!(dom.learningCategorySelect && select === dom.learningCategorySelect);
  
  select.innerHTML = '<option value="">Categoryを選択してください</option>';
  getVisibleCategories().forEach(function(cat) {
    var option = document.createElement('option');
    option.value = cat.no;
    option.textContent = formatCategoryOptionText(cat, {
      withAudioDlLack: isHomeSelect,
      breakAfterColon: isHomeSelect || isLearningSelect
    });
    select.appendChild(option);
  });
  
  if (selectedValue != null && selectedValue !== '' && isCategoryNoVisible(selectedValue)) {
    select.value = String(selectedValue);
  } else {
    select.value = '';
  }
  
  syncCustomCategorySelect(select);
}

/**
 * ネイティブselect用のカスタムUIを用意（全文折り返し表示）
 * @param {HTMLSelectElement} select
 */
function ensureCustomCategorySelect(select) {
  if (!select || select.dataset.customSelectReady === '1') {
    return;
  }
  var container = select.closest('.select-container');
  if (!container) {
    return;
  }
  
  select.classList.add('native-category-select-hidden');
  
  var custom = document.createElement('div');
  custom.className = 'custom-category-select';
  custom.setAttribute('data-for-select', select.id || '');
  
  var trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'custom-category-select-trigger';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  
  var panel = document.createElement('div');
  panel.className = 'custom-category-select-panel';
  panel.setAttribute('role', 'listbox');
  
  custom.appendChild(trigger);
  custom.appendChild(panel);
  if (select.nextSibling) {
    container.insertBefore(custom, select.nextSibling);
  } else {
    container.appendChild(custom);
  }
  
  trigger.addEventListener('click', function(e) {
    e.preventDefault();
    e.stopPropagation();
    if (select.disabled || trigger.disabled) {
      return;
    }
    var willOpen = !custom.classList.contains('is-open');
    closeAllCustomCategorySelects();
    if (willOpen) {
      custom.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      // レイアウト確定後に選択中項目へスクロール（未選択時は先頭のまま）
      requestAnimationFrame(function() {
        requestAnimationFrame(function() {
          scrollCustomCategorySelectToSelected(custom);
        });
      });
    }
  });
  
  select.dataset.customSelectReady = '1';
}

/**
 * カスタムカテゴリパネルを選択中オプションが見える位置へスクロール
 * 未選択（空value）のときは先頭のまま
 * @param {HTMLElement} custom
 */
function scrollCustomCategorySelectToSelected(custom) {
  if (!custom) return;
  var panel = custom.querySelector('.custom-category-select-panel');
  if (!panel) return;
  
  var selected = panel.querySelector('.custom-category-select-option.is-selected');
  if (!selected) return;
  
  var selectedValue = selected.getAttribute('data-value');
  if (!selectedValue) return; // プレースホルダ（未選択）は先頭のまま
  
  try {
    selected.scrollIntoView({ block: 'center', inline: 'nearest' });
  } catch (e) {
    // 古い環境向けフォールバック
    var panelTop = panel.scrollTop;
    var optionTop = selected.offsetTop;
    var optionBottom = optionTop + selected.offsetHeight;
    var viewBottom = panelTop + panel.clientHeight;
    if (optionTop < panelTop) {
      panel.scrollTop = optionTop;
    } else if (optionBottom > viewBottom) {
      panel.scrollTop = optionBottom - panel.clientHeight;
    }
  }
}

/**
 * 開いているカスタムカテゴリselectをすべて閉じる
 */
function closeAllCustomCategorySelects() {
  var opens = document.querySelectorAll('.custom-category-select.is-open');
  for (var i = 0; i < opens.length; i++) {
    opens[i].classList.remove('is-open');
    var trig = opens[i].querySelector('.custom-category-select-trigger');
    if (trig) {
      trig.setAttribute('aria-expanded', 'false');
    }
  }
}

/**
 * ネイティブselectの内容をカスタムUIへ同期
 * @param {HTMLSelectElement} select
 */
function syncCustomCategorySelect(select) {
  if (!select) return;
  ensureCustomCategorySelect(select);
  var container = select.closest('.select-container');
  if (!container) return;
  var custom = container.querySelector('.custom-category-select');
  if (!custom) return;
  var trigger = custom.querySelector('.custom-category-select-trigger');
  var panel = custom.querySelector('.custom-category-select-panel');
  if (!trigger || !panel) return;
  
  trigger.disabled = !!select.disabled;
  panel.innerHTML = '';
  
  var selectedLabel = 'Categoryを選択してください';
  var selectedCat = null;
  var isHomeSelect = !!(dom.categorySelect && select === dom.categorySelect);
  for (var i = 0; i < select.options.length; i++) {
    var opt = select.options[i];
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'custom-category-select-option';
    btn.textContent = opt.textContent;
    btn.setAttribute('data-value', opt.value);
    btn.setAttribute('role', 'option');
    
    if (opt.disabled) {
      btn.disabled = true;
      btn.classList.add('is-disabled');
    }
    if (opt.selected || String(opt.value) === String(select.value)) {
      btn.classList.add('is-selected');
      btn.setAttribute('aria-selected', 'true');
      selectedLabel = opt.textContent || selectedLabel;
      if (opt.value) {
        selectedCat = findCategoryByNo(opt.value);
      }
    } else {
      btn.setAttribute('aria-selected', 'false');
    }
    
    (function(optionValue, isDisabled) {
      btn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        if (isDisabled) {
          return;
        }
        if (String(select.value) !== String(optionValue)) {
          select.value = optionValue;
          var changeEvent = new Event('change', { bubbles: true });
          select.dispatchEvent(changeEvent);
        }
        closeAllCustomCategorySelects();
        syncCustomCategorySelect(select);
      });
    })(opt.value, opt.disabled);
    
    panel.appendChild(btn);
  }
  
  trigger.textContent = selectedLabel;
  if (isHomeSelect) {
    trigger.classList.toggle('is-title-audio-lack', isCategoryHomeTitleAudioLack_(selectedCat));
  } else {
    trigger.classList.remove('is-title-audio-lack');
  }
}

/**
 * 学習完了時：Categoryドロップダウンを表示（Listは出さない）
 */
function showLearningCategorySelect() {
  var currentCategory = dom.currentCategory;
  var container = dom.learningCategorySelectContainer;
  var learningSelect = dom.learningCategorySelect;
  
  if (currentCategory) {
    currentCategory.classList.add('is-hidden');
    currentCategory.style.display = 'none';
  }
  if (container) {
    container.style.display = 'block';
  }
  populateCategorySelectOptions(learningSelect, categoryCatalog.no);
  if (typeof updateCategoryNameEditPencil === 'function') {
    updateCategoryNameEditPencil();
  }
}

/**
 * 学習中表示に戻す（ドロップダウンを隠す）
 */
function hideLearningCategorySelect() {
  var currentCategory = dom.currentCategory;
  var container = dom.learningCategorySelectContainer;
  var learningSelect = dom.learningCategorySelect;
  
  if (currentCategory) {
    currentCategory.classList.remove('is-hidden');
    currentCategory.style.display = '';
  }
  if (container) {
    container.style.display = 'none';
  }
  if (learningSelect) {
    learningSelect.value = '';
  }
  if (typeof updateCategoryNameEditPencil === 'function') {
    updateCategoryNameEditPencil();
  }
  setListNavContainerVisible('screen2ListNavContainer', false);
  // 完了UIを閉じるときは領域も解放（高さ予約を残さない）
  var screen2Nav = dom.screen2ListNavContainer;
  if (screen2Nav) {
    screen2Nav.style.display = 'none';
  }
  var learningListPrevButton = dom.learningListPrevButton;
  var learningListNextButton = dom.learningListNextButton;
  if (learningListPrevButton) {
    learningListPrevButton.disabled = true;
  }
  if (learningListNextButton) {
    learningListNextButton.disabled = true;
  }
  updateCategoryNavIndicatorElement(dom.learningCategoryNavInfo, null);
}

/**
 * HOME Category：学習セットが未完成か
 * @param {Object|null} cat
 * @returns {boolean}
 */
function isCategoryHomeAudioDlLack_(cat) {
  if (!cat || cat.no == null || isEndCategory(cat)) {
    return false;
  }
  if (!audioStock || !audioStock.idbInventoryReady) {
    return false;
  }
  if (typeof isCategoryLearningSetComplete === 'function') {
    return !isCategoryLearningSetComplete(cat);
  }
  var progress = typeof buildCategoryIdbProgressMap === 'function'
    ? buildCategoryIdbProgressMap()[String(cat.no)]
    : null;
  return !!(progress && progress.setComplete !== true);
}

/**
 * HOME Category：セット未完成か（閉じた表示の赤用）
 * @param {Object|null} cat
 * @returns {boolean}
 */
function isCategoryHomeTitleAudioLack_(cat) {
  return isCategoryHomeAudioDlLack_(cat);
}

/**
 * カテゴリドロップダウン用の表示文言を生成
 * 例）[1] 名前（5問）：2026/8/1 （3/1回） ／ 空欄ありは（5問）：-（回数なし）
 * 括弧内は Category_Order（無ければ Category_No）
 * @param {Object} cat
 * @param {{withAudioDlLack?: boolean, breakAfterColon?: boolean}} [options]
 *   HOME用。不足時末尾に「カテゴリ内 k/m」／「：」直後で改行
 * @returns {string}
 */
function formatCategoryOptionText(cat, options) {
  // ENDは区切り表示のみ（番号・問数・日付・回数なし）
  if (isEndCategory(cat)) {
    return 'END';
  }
  var breakAfterColon = !!(options && options.breakAfterColon);
  var colonSep = breakAfterColon ? '：\n' : '：';
  var orderLabel = getCategoryOrderSortValue(cat);
  var visibleName = (typeof categoryVisibleName_ === 'function')
    ? categoryVisibleName_(cat.name)
    : String(cat.name || '').trim();
  var displayText = '[' + orderLabel + '] ' + visibleName;
  var countForDisplay = cat.count;
  if (typeof isAudioDownloadEnabled === 'function' && !isAudioDownloadEnabled() &&
      typeof countLocalReadyItemsInCategory === 'function') {
    countForDisplay = countLocalReadyItemsInCategory(cat.no);
  }
  if (countForDisplay !== undefined && countForDisplay !== null) {
    displayText += '（' + countForDisplay + '問）';
    var lastDateValue = normalizeLastDate(cat.last_date || '');
    if (lastDateValue) {
      // 全行に学習日あり → 日時 + MAX(Retry)/MIN(Total)
      // OFF時もシート集計の日時／回数はそのまま（揃い問題だけの再集計はしない）
      var n = getRetryCountNumber(cat.max_retry_count);
      var m = getRetryCountNumber(cat.min_total_study_count);
      displayText += colonSep + formatYmdForDisplay(lastDateValue) + ' （' + n + '/' + m + '回）';
    } else {
      // 学習日が1つでも空 →「-」（回数は出さない）
      displayText += colonSep + '-';
    }
  }
  if (options && options.withAudioDlLack && isCategoryHomeAudioDlLack_(cat)) {
    var prep = typeof getCategoryPrepProgressCounts_ === 'function'
      ? getCategoryPrepProgressCounts_(cat)
      : null;
    if (prep && prep.target > 0) {
      displayText += '　カテゴリ内 ' + prep.ready + '/' + prep.target;
    } else {
      displayText += '　カテゴリ内';
    }
  }
  return displayText;
}

/**
 * HOME の Category／List の音声DL表示を IdB 集計に合わせて更新
 */
function refreshHomeCategoryAudioDlUi() {
  if (typeof isHomeScreenActive === 'function' && !isHomeScreenActive()) {
    return;
  }
  var select = dom.categorySelect;
  if (select) {
    for (var i = 0; i < select.options.length; i++) {
      var opt = select.options[i];
      if (!opt.value) {
        continue;
      }
      var cat = findCategoryByNo(opt.value);
      if (cat) {
        opt.textContent = formatCategoryOptionText(cat, {
          withAudioDlLack: true,
          breakAfterColon: true
        });
      }
    }
    syncCustomCategorySelect(select);
  }
  if (studyEnd.done) {
    return;
  }
  if (typeof homeListNeedsFullReload === 'function' && homeListNeedsFullReload()) {
    if (typeof displayHomeList === 'function') {
      displayHomeList();
    }
    return;
  }
  if (typeof refreshHomeListQaAudioLackClasses === 'function') {
    refreshHomeListQaAudioLackClasses();
  }
}

/**
 * List（当該カテゴリの全問）から最終学習日時を算出
 * 1つでも空欄なら空文字、全行埋まりなら最新日時（yyyy-mm-dd HH:mm または日付のみ）
 * @param {Array} items
 * @returns {string}
 */
function computeCategoryLastDateFromItems(items) {
  if (!items || items.length === 0) {
    return '';
  }
  var latest = '';
  for (var i = 0; i < items.length; i++) {
    var ymdHm = normalizeLastDate(items[i] ? items[i].last_date : '');
    if (!ymdHm) {
      return '';
    }
    if (!latest || ymdHm > latest) {
      latest = ymdHm;
    }
  }
  return latest;
}

/**
 * Listから回数集計（n=MAX RetryCount, m=MIN TotalStudyCount。空欄は0）
 * @param {Array} items
 * @returns {{max_retry_count: number, min_total_study_count: number}}
 */
function computeCategoryStudyCountsFromItems(items) {
  var maxRetry = 0;
  var minTotal = 0;
  if (!items || items.length === 0) {
    return { max_retry_count: 0, min_total_study_count: 0 };
  }
  for (var i = 0; i < items.length; i++) {
    var item = items[i] || {};
    var retryNum = getRetryCountNumber(item.retry_count);
    var totalNum = getRetryCountNumber(item.total_study_count);
    if (i === 0) {
      maxRetry = retryNum;
      minTotal = totalNum;
    } else {
      if (retryNum > maxRetry) maxRetry = retryNum;
      if (totalNum < minTotal) minTotal = totalNum;
    }
  }
  return {
    max_retry_count: maxRetry,
    min_total_study_count: minTotal
  };
}

/**
 * 表示中Listの学習日・回数をカテゴリドロップダウンへ反映（HOME時の即時更新用）
 */
function syncCategoryLastDateFromList() {
  if (categoryCatalog.no == null || categoryCatalog.no === '') {
    return;
  }
  if (!categoryCatalog.items || categoryCatalog.items.length === 0) {
    return;
  }
  var lastDate = computeCategoryLastDateFromItems(categoryCatalog.items);
  var studyCounts = computeCategoryStudyCountsFromItems(categoryCatalog.items);
  var catRef = null;
  if (categoryCatalog.list && categoryCatalog.list.length) {
    for (var i = 0; i < categoryCatalog.list.length; i++) {
      if (String(categoryCatalog.list[i].no) === String(categoryCatalog.no)) {
        categoryCatalog.list[i].last_date = lastDate;
        categoryCatalog.list[i].count = categoryCatalog.items.length;
        categoryCatalog.list[i].max_retry_count = studyCounts.max_retry_count;
        categoryCatalog.list[i].min_total_study_count = studyCounts.min_total_study_count;
        catRef = categoryCatalog.list[i];
        break;
      }
    }
  }
  var select = dom.categorySelect;
  if (select && catRef) {
    for (var j = 0; j < select.options.length; j++) {
      if (String(select.options[j].value) === String(categoryCatalog.no)) {
        select.options[j].textContent = formatCategoryOptionText(catRef, {
          withAudioDlLack: true,
          breakAfterColon: true
        });
        break;
      }
    }
    syncCustomCategorySelect(select);
  }
  var learningSelect = dom.learningCategorySelect;
  var learningContainer = dom.learningCategorySelectContainer;
  if (learningSelect && catRef && learningContainer && learningContainer.style.display !== 'none') {
    for (var k = 0; k < learningSelect.options.length; k++) {
      if (String(learningSelect.options[k].value) === String(categoryCatalog.no)) {
        learningSelect.options[k].textContent = formatCategoryOptionText(catRef, {
          breakAfterColon: true
        });
        break;
      }
    }
    syncCustomCategorySelect(learningSelect);
  }
}
