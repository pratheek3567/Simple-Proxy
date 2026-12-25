// Replaces libcurl/certs.c: the same certificates, for OpenSSL instead of Mbed TLS.
// They're read once into one store that every connection shares, instead of from text for each one.
#include <stdlib.h>
#include <string.h>

#include <openssl/evp.h>
#include <openssl/ssl.h>
#include <openssl/x509.h>

#include "curl/curl.h"

#include "cacert.h"

static unsigned char* cacert_pem = NULL;
static X509_STORE* ca_store = NULL;

// The certificates as text (libcurl.get_cacert), made when asked for.
unsigned char* get_cacert() {
  if (cacert_pem != NULL) return cacert_pem;
  const char* begin = "-----BEGIN CERTIFICATE-----\n";
  const char* end = "\n-----END CERTIFICATE-----\n";
  size_t len = 1;
  for (int i = 0; i < _cert_count; i++) len += strlen(begin) + strlen(end) + 4 * ((_cert_lengths[i] + 2) / 3) + 1;
  cacert_pem = malloc(len);
  size_t at = 0;
  for (int i = 0; i < _cert_count; i++) {
    strcpy((char*) cacert_pem + at, begin);
    at += strlen(begin);
    at += EVP_EncodeBlock(cacert_pem + at, _certs[i], _cert_lengths[i]);
    strcpy((char*) cacert_pem + at, end);
    at += strlen(end);
  }
  cacert_pem[at] = '\0';
  return cacert_pem;
}

static X509_STORE* get_ca_store() {
  if (ca_store != NULL) return ca_store;
  ca_store = X509_STORE_new();
  for (int i = 0; i < _cert_count; i++) {
    const unsigned char* der = _certs[i];
    X509* cert = d2i_X509(NULL, &der, _cert_lengths[i]);
    if (cert == NULL) continue;
    X509_STORE_add_cert(ca_store, cert);
    X509_free(cert);
  }
  // As curl sets them for its own store.
  X509_STORE_set_flags(ca_store, X509_V_FLAG_TRUSTED_FIRST | X509_V_FLAG_PARTIAL_CHAIN);
  return ca_store;
}

// CURLOPT_SSL_CTX_FUNCTION
CURLcode use_ca_store(CURL* handle, void* ssl_ctx, void* arg) {
  SSL_CTX_set1_cert_store((SSL_CTX*) ssl_ctx, get_ca_store());
  return CURLE_OK;
}

void init_curl() {
  curl_global_init(CURL_GLOBAL_DEFAULT);
}
