/*
Copyright 2026.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

package config

import (
	"bytes"
	"context"
	"encoding/base64"
	"fmt"

	corev1 "k8s.io/api/core/v1"
	apierrors "k8s.io/apimachinery/pkg/api/errors"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/types"

	configv1alpha1 "github.com/educates/educates-training-platform/installer/operator/api/config/v1alpha1"
)

const (
	// acmeEABKeySecretField is the spec path of the reference to the HMAC
	// key of an ACME External Account Binding (EAB), used in condition
	// messages and cache-miss warnings.
	acmeEABKeySecretField = "spec.ingress.certificates.bundledCertManager.acme.externalAccountBinding.keySecretRef"

	// acmeEABSourceDefaultKey is the key of the referenced Secret that
	// holds the HMAC key when the reference names none.
	acmeEABSourceDefaultKey = "secret"

	// acmeEABCopyKey is the key holding the HMAC key in cert-manager's
	// copy, whatever key the referenced Secret uses.
	acmeEABCopyKey = "secret"
)

// Reasons the EAB HMAC key cannot be used, reported on CertificatesReady.
const (
	reasonEABKeyNotFound    = "ExternalAccountBindingKeyNotFound"
	reasonEABKeyIncomplete  = "ExternalAccountBindingKeyIncomplete"
	reasonEABKeyUnparseable = "ExternalAccountBindingKeyUnparseable"
)

// readACMEEABKey reads the EAB HMAC key eab references and checks it as
// cert-manager does before it registers an ACME account: the Secret
// exists, holds the key, and the key is unpadded base64url. cert-manager
// reports any of these only on its ClusterIssuer, so a key that fails is a
// validation failure here, with its own CertificatesReady reason. It
// returns the key still encoded, as cert-manager reads it, without any
// surrounding whitespace, which cert-manager does not strip.
func (r *EducatesClusterConfigReconciler) readACMEEABKey(ctx context.Context, eab *configv1alpha1.ACMEExternalAccountBinding) ([]byte, error) {
	invalid := func(reason, format string, args ...any) error {
		return &validationError{
			Field:           acmeEABKeySecretField,
			Reason:          fmt.Sprintf(format, args...),
			ConditionType:   conditionCertificatesReady,
			ConditionReason: reason,
		}
	}

	ref := eab.KeySecretRef
	key := types.NamespacedName{
		Namespace: r.secretRefNamespace(secretReferenceOf(ref)),
		Name:      ref.Name,
	}
	r.warnIfCacheMiss(ctx, key.Namespace, acmeEABKeySecretField)

	// APIReader bypasses the controller-runtime cache, which covers only
	// the namespaces collected at startup.
	secret := &corev1.Secret{}
	if err := r.APIReader.Get(ctx, key, secret); err != nil {
		if apierrors.IsNotFound(err) {
			return nil, invalid(reasonEABKeyNotFound, "Secret %s not found", key)
		}
		return nil, fmt.Errorf("read external account binding key Secret %s: %w", key, err)
	}

	dataKey := ref.Key
	if dataKey == "" {
		dataKey = acmeEABSourceDefaultKey
	}
	encoded := bytes.TrimSpace(secret.Data[dataKey])
	if len(encoded) == 0 {
		return nil, invalid(reasonEABKeyIncomplete, "Secret %s is missing required key %q", key, dataKey)
	}
	if _, err := base64.RawURLEncoding.DecodeString(string(encoded)); err != nil {
		return nil, invalid(reasonEABKeyUnparseable, "Secret %s key %q is not unpadded base64url: %v", key, dataKey, err)
	}
	return encoded, nil
}

// acmeExternalAccountBinding returns the Managed-mode ACME issuer's
// External Account Binding, or nil when the spec does not issue the
// wildcard certificate through ACME or sets none.
func acmeExternalAccountBinding(obj *configv1alpha1.EducatesClusterConfig) *configv1alpha1.ACMEExternalAccountBinding {
	if obj.Spec.Ingress == nil {
		return nil
	}
	certs := obj.Spec.Ingress.Certificates
	if certs.Provider != configv1alpha1.CertificatesProviderBundledCertManager ||
		certs.BundledCertManager == nil ||
		certs.BundledCertManager.IssuerType != configv1alpha1.IssuerTypeACME ||
		certs.BundledCertManager.ACME == nil {
		return nil
	}
	return certs.BundledCertManager.ACME.ExternalAccountBinding
}

// ensureACMEEABKeyCopy copies the EAB HMAC key eab references, and nothing
// else its Secret holds, into educates-acme-eab in cert-manager's
// namespace, where a ClusterIssuer reads its Secrets. The copy keeps the
// key under one fixed name, whatever name the source uses.
func (r *EducatesClusterConfigReconciler) ensureACMEEABKeyCopy(ctx context.Context, owner *configv1alpha1.EducatesClusterConfig, eab *configv1alpha1.ACMEExternalAccountBinding) error {
	key, err := r.readACMEEABKey(ctx, eab)
	if err != nil {
		return err
	}
	return r.applyCertManagerSecret(ctx, owner, acmeEABKeySecret, corev1.SecretTypeOpaque,
		map[string][]byte{acmeEABCopyKey: key})
}

// deleteACMEEABKeyCopy removes cert-manager's copy of the EAB HMAC key, if
// there is one. The Secret the spec references is left alone.
func (r *EducatesClusterConfigReconciler) deleteACMEEABKeyCopy(ctx context.Context) error {
	if err := r.deleteIfPresent(ctx, &corev1.Secret{
		ObjectMeta: metav1.ObjectMeta{Namespace: certManagerNamespace, Name: acmeEABKeySecret},
	}); err != nil {
		return fmt.Errorf("delete copied external account binding key Secret: %w", err)
	}
	return nil
}

// secretReferenceOf returns the Secret a key reference names, without the
// key.
func secretReferenceOf(ref configv1alpha1.SecretKeyRef) configv1alpha1.SecretReference {
	return configv1alpha1.SecretReference{Name: ref.Name, Namespace: ref.Namespace}
}
