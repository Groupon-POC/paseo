// Added for Groupon Desk (fork of Paseo, Apache-2.0): PBKDF2-HMAC-SHA256 through CommonCrypto, for the vault key on iOS.
//
// Hermes has no WebCrypto, and the pure-JS PBKDF2 needs about 80 s for the vault's 600,000 rounds on
// an iPhone 12. CommonCrypto does the same in well under a second. Bytes cross the bridge as base64
// so the passphrase reaches CommonCrypto exactly as JS encoded it (UTF-8 of its NFC form).

import CommonCrypto
import ExpoModulesCore

internal final class Pbkdf2InputException: Exception, @unchecked Sendable {
  override var reason: String {
    "The passphrase or the salt is not base64."
  }
}

internal final class Pbkdf2FailedException: GenericException<Int32>, @unchecked Sendable {
  override var reason: String {
    "CommonCrypto refused to derive the key (status \(param))."
  }
}

public class GrouponPbkdf2Module: Module {
  public func definition() -> ModuleDefinition {
    Name("GrouponPbkdf2")

    // An AsyncFunction runs on the module's background queue, never on the JS or main thread.
    AsyncFunction("deriveKeySha256") { (password: String, salt: String, iterations: Int, length: Int) throws -> String in
      guard let passwordData = Data(base64Encoded: password),
            let saltData = Data(base64Encoded: salt),
            iterations > 0,
            length > 0 else {
        throw Pbkdf2InputException()
      }
      var derived = Data(count: length)
      let status = derived.withUnsafeMutableBytes { derivedBytes in
        passwordData.withUnsafeBytes { passwordBytes in
          saltData.withUnsafeBytes { saltBytes in
            CCKeyDerivationPBKDF(
              CCPBKDFAlgorithm(kCCPBKDF2),
              passwordBytes.bindMemory(to: CChar.self).baseAddress,
              passwordData.count,
              saltBytes.bindMemory(to: UInt8.self).baseAddress,
              saltData.count,
              CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
              UInt32(iterations),
              derivedBytes.bindMemory(to: UInt8.self).baseAddress,
              length
            )
          }
        }
      }
      guard status == Int32(kCCSuccess) else {
        throw Pbkdf2FailedException(status)
      }
      return derived.base64EncodedString()
    }
  }
}
