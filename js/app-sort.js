/**
 * カテゴリ番号の数値化（比較用）
 * @param {*} value
 * @returns {number}
 */
function getCategoryNoSortValue(value) {
  var n = Number(value);
  return isNaN(n) ? 0 : n;
}

/**
 * カテゴリ表示順の数値化（order 優先、無ければ Category_No）
 * @param {Object|null|undefined} catOrItem
 * @returns {number}
 */
function getCategoryOrderSortValue(catOrItem) {
  if (!catOrItem) {
    return 0;
  }
  var raw = catOrItem.order != null ? catOrItem.order : catOrItem.category_order;
  if (raw != null && raw !== '') {
    var o = Number(raw);
    if (!isNaN(o)) {
      return o;
    }
  }
  return getCategoryNoSortValue(catOrItem.no != null ? catOrItem.no : catOrItem.category_no);
}
