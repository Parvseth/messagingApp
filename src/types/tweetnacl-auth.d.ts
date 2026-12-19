declare module 'tweetnacl-auth' {
  /**
   * Computes the HMAC-SHA-512-256 of the given message using the given key.
   * @param message - The message to hash as Uint8Array
   * @param key - The key to use for HMAC as Uint8Array (must be 32 bytes)
   * @returns The 32-byte HMAC
   */
  function auth(message: Uint8Array, key: Uint8Array): Uint8Array;

  namespace auth {
    /** Length of the HMAC-SHA-512-256 output in bytes (32) */
    const authLength: number;
    /** Length of the HMAC key in bytes (32) */
    const keyLength: number;

    /**
     * Verifies the HMAC-SHA-512-256 of the given message using the given key.
     * @param mac - The MAC to verify as Uint8Array
     * @param message - The message to hash as Uint8Array
     * @param key - The key to use for HMAC as Uint8Array
     * @returns True if verification succeeds
     */
    function verify(mac: Uint8Array, message: Uint8Array, key: Uint8Array): boolean;
  }

  export = auth;
}
