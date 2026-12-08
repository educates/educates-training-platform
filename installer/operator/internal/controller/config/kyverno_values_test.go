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
	"testing"

	corev1 "k8s.io/api/core/v1"
	apiequality "k8s.io/apimachinery/pkg/api/equality"
	"k8s.io/apimachinery/pkg/api/resource"
	"k8s.io/apimachinery/pkg/runtime"

	vendoredcharts "github.com/educates/educates-training-platform/installer/operator/vendored-charts"
)

// At the chart's 128Mi memory limit, the Kyverno reports controller
// stays pinned at the limit and keeps reading its own binary back from
// disk, so the operator raises its limit to 256Mi and keeps the chart's
// request. The expected values are those of chart 3.9.2: a chart bump
// that changes the controller's limit or request fails here, as a
// prompt to measure the reports controller of the new Kyverno again.
func TestBundledKyvernoReportsControllerMemoryLimit(t *testing.T) {
	const workload, container = "Deployment kyverno-reports-controller", "controller"

	chartDefaults := renderedContainer(t,
		renderChartDocuments(t, vendoredcharts.Kyverno, kyvernoReleaseName, kyvernoNamespace, map[string]any{}),
		workload, container)
	expectReportsControllerResources(t, "chart defaults", chartDefaults.Resources, "128Mi")

	operatorValues := renderedContainer(t,
		renderChartDocuments(t, vendoredcharts.Kyverno, kyvernoReleaseName, kyvernoNamespace,
			renderKyvernoValues(imageRegistryTestConfig(""))),
		workload, container)
	expectReportsControllerResources(t, "operator values", operatorValues.Resources, "256Mi")
}

// expectReportsControllerResources fails t unless got holds the given
// memory limit and the reports controller's request in chart 3.9.2.
func expectReportsControllerResources(t *testing.T, rendering string, got corev1.ResourceRequirements, memoryLimit string) {
	t.Helper()
	want := corev1.ResourceRequirements{
		Limits: corev1.ResourceList{
			corev1.ResourceMemory: resource.MustParse(memoryLimit),
		},
		Requests: corev1.ResourceList{
			corev1.ResourceCPU:    resource.MustParse("100m"),
			corev1.ResourceMemory: resource.MustParse("64Mi"),
		},
	}
	if !apiequality.Semantic.DeepEqual(got, want) {
		t.Errorf("reports controller resources with %s:\n got: limits %v, requests %v\nwant: limits %v, requests %v",
			rendering,
			quantityStrings(got.Limits), quantityStrings(got.Requests),
			quantityStrings(want.Limits), quantityStrings(want.Requests))
	}
}

// renderedContainer returns the container named container in the pod
// spec of workload, named as renderedPodSpecs names its owner, among
// the decoded manifests docs, and fails t when either is missing.
func renderedContainer(t *testing.T, docs []any, workload, container string) corev1.Container {
	t.Helper()
	for _, pod := range renderedPodSpecs(docs) {
		if pod.owner != workload {
			continue
		}
		var spec corev1.PodSpec
		if err := runtime.DefaultUnstructuredConverter.FromUnstructured(pod.spec, &spec); err != nil {
			t.Fatalf("decode pod spec of %s: %v", workload, err)
		}
		for _, c := range spec.Containers {
			if c.Name == container {
				return c
			}
		}
		t.Fatalf("%s has no container %s", workload, container)
	}
	t.Fatalf("chart rendered no %s", workload)
	return corev1.Container{}
}

// quantityStrings renders each quantity of list in its canonical form,
// for failure messages.
func quantityStrings(list corev1.ResourceList) map[corev1.ResourceName]string {
	out := make(map[corev1.ResourceName]string, len(list))
	for name, quantity := range list {
		out[name] = quantity.String()
	}
	return out
}
