// cryptoUtils.js
import CryptoJS from "crypto-js";

// Replace before use. Steps are in README.md under "Encryption secrets".
// SECRET_KEY must be exactly 16, 24, or 32 characters. INIT_VECTOR must be exactly 16 characters.
const SECRET_KEY = "YOUR_AES_KEY_16B";
const INIT_VECTOR = "YOUR_AES_IV_16CH";

// Convert key and IV to WordArray
const key = CryptoJS.enc.Utf8.parse(SECRET_KEY);
const iv = CryptoJS.enc.Utf8.parse(INIT_VECTOR);

/**
 * Encrypt data using AES-CBC with PKCS7 padding
 * @param {Object} data - The data to encrypt
 * @returns {string} - Base64 encoded ciphertext
 */
export function encryptData(data) {
    const ciphertext = CryptoJS.AES.encrypt(JSON.stringify(data), key, {
        iv: iv,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
    }).toString();
    return ciphertext;
}

/**
 * Decrypt data using AES-CBC with PKCS7 padding
 * @param {string} ciphertext - Base64 encoded ciphertext
 * @returns {Object} - Decrypted data
 */
export function decryptData(ciphertext) {
    const bytes = CryptoJS.AES.decrypt(ciphertext, key, {
        iv: iv,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
    });
    const decryptedData = JSON.parse(bytes.toString(CryptoJS.enc.Utf8));
    // console.log(decryptedData,"decryptedData")
    return decryptedData;
}
