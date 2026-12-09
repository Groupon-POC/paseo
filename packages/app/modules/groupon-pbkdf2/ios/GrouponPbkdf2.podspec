# Added for Groupon Desk (fork of Paseo, Apache-2.0): PBKDF2-HMAC-SHA256 through CommonCrypto, for the vault key on iOS.
Pod::Spec.new do |s|
  s.name           = 'GrouponPbkdf2'
  s.version        = '0.1.0'
  s.summary        = 'PBKDF2-HMAC-SHA256 for the Groupon Desk vault'
  s.description    = 'PBKDF2-HMAC-SHA256 through CommonCrypto, off the JS thread'
  s.license        = 'Apache-2.0'
  s.author         = 'Groupon Desk'
  s.homepage       = 'https://github.com/Groupon-POC/paseo'
  s.platforms      = { :ios => '13.4' }
  s.swift_version  = '5.4'
  s.source         = { :path => '.' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,swift}"
end
