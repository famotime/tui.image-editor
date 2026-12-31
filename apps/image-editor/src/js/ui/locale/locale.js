/**
 * Translate messages
 */
class Locale {
  constructor(locale = {}) {
    this._locale = locale || {};
  }

  /**
   * localize message
   * @param {string} message - message who will be localized
   * @returns {string}
   */
  localize(message) {
    if (this._locale && Object.prototype.hasOwnProperty.call(this._locale, message)) {
      return this._locale[message];
    }

    return message;
  }
}

export default Locale;
