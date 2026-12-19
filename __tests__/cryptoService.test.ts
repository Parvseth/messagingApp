import { CryptoService, RatchetState } from '../src/services/cryptoService';

describe('CryptoService and RatchetState', () => {
  it('should generate unique Curve25519 keypairs correctly', () => {
    const keyPairA = CryptoService.generateKeyPair();
    const keyPairB = CryptoService.generateKeyPair();

    expect(keyPairA.publicKey).toBeDefined();
    expect(keyPairA.secretKey).toBeDefined();
    expect(keyPairA.publicKey).not.toEqual(keyPairB.publicKey);
    expect(keyPairA.secretKey).not.toEqual(keyPairB.secretKey);
  });

  it('should compute identical shared keys symmetrically and different keys for other pairs', () => {
    const pairA = CryptoService.generateKeyPair();
    const pairB = CryptoService.generateKeyPair();
    const pairC = CryptoService.generateKeyPair();

    const sharedAB = CryptoService.computeSharedKey(pairA.secretKey, pairB.publicKey);
    const sharedBA = CryptoService.computeSharedKey(pairB.secretKey, pairA.publicKey);
    const sharedAC = CryptoService.computeSharedKey(pairA.secretKey, pairC.publicKey);

    expect(sharedAB).toEqual(sharedBA);
    expect(sharedAB.length).toBe(32);
    expect(sharedAB).not.toEqual(sharedAC);
  });

  it('should encrypt and decrypt text messages including unicode and empty strings', () => {
    const pairA = CryptoService.generateKeyPair();
    const pairB = CryptoService.generateKeyPair();
    const sharedKey = CryptoService.computeSharedKey(pairA.secretKey, pairB.publicKey);

    for (const message of ['Hello world', '', 'E2EE 🔐🚀 नमस्ते こんにちは']) {
      const encrypted = CryptoService.encryptMessage(message, sharedKey);

      expect(encrypted.ciphertext).toBeDefined();
      expect(encrypted.nonce).toBeDefined();
      expect(encrypted.ciphertext).not.toBe(message);

      const decrypted = CryptoService.decryptMessage(
        encrypted.ciphertext,
        encrypted.nonce,
        sharedKey
      );
      expect(decrypted).toBe(message);
    }
  });

  it('should produce different ciphertexts for identical plaintexts (random nonce)', () => {
    const sharedKey = new Uint8Array(32).fill(7);
    const first = CryptoService.encryptMessage('same message', sharedKey);
    const second = CryptoService.encryptMessage('same message', sharedKey);

    expect(first.nonce).not.toBe(second.nonce);
    expect(first.ciphertext).not.toBe(second.ciphertext);
  });

  it('should return null when decrypting with the wrong key or tampered payload', () => {
    const keyA = new Uint8Array(32).fill(1);
    const keyB = new Uint8Array(32).fill(2);

    const encrypted = CryptoService.encryptMessage('Secret payload', keyA);

    expect(CryptoService.decryptMessage(encrypted.ciphertext, encrypted.nonce, keyB)).toBeNull();
    expect(
      CryptoService.decryptMessage(encrypted.ciphertext.slice(0, -2) + 'AA', encrypted.nonce, keyA)
    ).toBeNull();
    expect(CryptoService.decryptMessage('not-base64!!!', encrypted.nonce, keyA)).toBeNull();
  });

  it('should encrypt and decrypt binary payloads and reject wrong keys', () => {
    const keyA = new Uint8Array(32).fill(3);
    const keyB = new Uint8Array(32).fill(4);
    const binary = new Uint8Array([0, 1, 2, 42, 127, 255]);

    const encrypted = CryptoService.encryptBinary(binary, keyA);
    const decrypted = CryptoService.decryptBinary(encrypted.ciphertext, encrypted.nonce, keyA);

    expect(decrypted).toEqual(binary);
    expect(CryptoService.decryptBinary(encrypted.ciphertext, encrypted.nonce, keyB)).toBeNull();
  });

  it('should derive deterministic, distinct keys from symmetric and root ratchets', () => {
    const chainKey = new Uint8Array(32).fill(5);
    const step1 = CryptoService.advanceSymmetricRatchet(chainKey);
    const step1Repeat = CryptoService.advanceSymmetricRatchet(chainKey);

    expect(step1).toEqual(step1Repeat);
    expect(step1.nextChainKey).not.toEqual(step1.messageKey);
    expect(step1.nextChainKey).not.toEqual(chainKey);

    const rootKey = new Uint8Array(32).fill(6);
    const dhOutput = new Uint8Array(32).fill(8);
    const rootStep = CryptoService.advanceRootRatchet(rootKey, dhOutput);

    expect(rootStep.nextRootKey).not.toEqual(rootStep.nextChainKey);
    expect(rootStep.nextRootKey).not.toEqual(rootKey);
  });

  describe('RatchetState full encryption/decryption loop', () => {
    const createPair = () => {
      const initialSharedSecret = new Uint8Array(32).fill(9);
      const bobInitialPair = CryptoService.generateKeyPair();

      const alice = new RatchetState(initialSharedSecret, true, bobInitialPair.publicKey);
      const bob = new RatchetState(initialSharedSecret, false);
      bob.dhKeyPair = bobInitialPair;

      return { alice, bob };
    };

    it('should throw if encrypting before send chain is initialized', () => {
      const bob = new RatchetState(new Uint8Array(32).fill(9), false);
      expect(() => bob.encrypt('Hello?')).toThrow('Send chain not initialized');
    });

    it('should handle multi-turn back-and-forth messaging with DH ratcheting', () => {
      const { alice, bob } = createPair();

      const turns: { from: 'alice' | 'bob'; text: string }[] = [
        { from: 'alice', text: 'Hello Bob!' },
        { from: 'alice', text: 'Second message before reply' },
        { from: 'bob', text: 'Hi Alice!' },
        { from: 'alice', text: 'How are you?' },
        { from: 'bob', text: 'Doing great, E2EE works!' },
        { from: 'bob', text: 'Another message from Bob' },
        { from: 'alice', text: 'Final check 🎉' },
      ];

      let prevAliceDh = alice.dhKeyPair.publicKey;
      let prevBobDh = bob.dhKeyPair.publicKey;
      let aliceDhRotated = false;
      let bobDhRotated = false;

      for (const turn of turns) {
        if (turn.from === 'alice') {
          const env = alice.encrypt(turn.text);
          if (env.dhPubKey !== prevAliceDh) {
            aliceDhRotated = true;
            prevAliceDh = env.dhPubKey;
          }
          const dec = bob.decrypt(env.ciphertextBase64, env.nonceBase64, env.dhPubKey, env.msgNum);
          expect(dec).toBe(turn.text);
        } else {
          const env = bob.encrypt(turn.text);
          if (env.dhPubKey !== prevBobDh) {
            bobDhRotated = true;
            prevBobDh = env.dhPubKey;
          }
          const dec = alice.decrypt(
            env.ciphertextBase64,
            env.nonceBase64,
            env.dhPubKey,
            env.msgNum
          );
          expect(dec).toBe(turn.text);
        }
      }

      expect(aliceDhRotated).toBe(true);
      expect(bobDhRotated).toBe(true);
    });

    it('should decrypt out-of-order messages via skipped message keys and prevent replay', () => {
      const { alice, bob } = createPair();

      const msg0 = alice.encrypt('First');
      const msg1 = alice.encrypt('Second');
      const msg2 = alice.encrypt('Third');

      // Deliver msg2 first -> skips 0 and 1
      expect(bob.decrypt(msg2.ciphertextBase64, msg2.nonceBase64, msg2.dhPubKey, msg2.msgNum)).toBe(
        'Third'
      );

      // Deliver msg0 and msg1 out of order
      expect(bob.decrypt(msg0.ciphertextBase64, msg0.nonceBase64, msg0.dhPubKey, msg0.msgNum)).toBe(
        'First'
      );
      expect(bob.decrypt(msg1.ciphertextBase64, msg1.nonceBase64, msg1.dhPubKey, msg1.msgNum)).toBe(
        'Second'
      );

      // Replaying already-consumed skipped key must fail
      expect(
        bob.decrypt(msg0.ciphertextBase64, msg0.nonceBase64, msg0.dhPubKey, msg0.msgNum)
      ).toBeNull();
    });

    it('should roll back state when decryption fails on a tampered message', () => {
      const { alice, bob } = createPair();

      const msg0 = alice.encrypt('Legit message');
      const tamperedCipher = msg0.ciphertextBase64.slice(0, -2) + 'AA';

      const beforeDh = bob.dhKeyPair.publicKey;
      const beforeReceiveCount = bob.receiveCount;

      expect(bob.decrypt(tamperedCipher, msg0.nonceBase64, msg0.dhPubKey, msg0.msgNum)).toBeNull();

      // State must be unchanged so genuine message still decrypts
      expect(bob.dhKeyPair.publicKey).toBe(beforeDh);
      expect(bob.receiveCount).toBe(beforeReceiveCount);
      expect(bob.decrypt(msg0.ciphertextBase64, msg0.nonceBase64, msg0.dhPubKey, msg0.msgNum)).toBe(
        'Legit message'
      );
    });

    it('should enforce skip limit to protect against DoS', () => {
      const { alice, bob } = createPair();
      const msg = alice.encrypt('Test');

      expect(bob.decrypt(msg.ciphertextBase64, msg.nonceBase64, msg.dhPubKey, 1500)).toBeNull();
    });
  });
});
