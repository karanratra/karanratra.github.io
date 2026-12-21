---
layout: post
title: "Deprecating an Ineffective Kafka Share Consumer Option in Apache Camel"
description: "Apache Camel exposed a Kafka share-consumer setting that the client read but never used in a fetch request. This is how I traced the dead configuration path and deprecated it without breaking existing routes."
date: 2026-12-20 18:00:00 -0800
author: Karan Kumar Ratra
image: /assets/img/blog/apache-camel-kafka-share-option/cover-labeled.png
og_image: /assets/img/blog/apache-camel-kafka-share-option/cover-labeled.png
image_alt: "Labeled technical illustration showing a Camel route pipeline, Kafka Share configuration, active fetch limits, a ShareFetch request and the deprecated maxPartitionFetchBytes path"
image_caption: "The Kafka share consumer accepts max.partition.fetch.bytes into its configuration object but does not use that value when it builds a fetch request."
categories: [open-source, distributed-systems]
tags: [apache-camel, apache-kafka, java, kafka-share-consumer, configuration]
featured: true
zoomable: true
disclosure: "This article describes my contribution to the open-source Apache Camel project. The issue, pull request, source changes, reviews and CI results linked here are public project records."
---

Configuration is part of a software product's contract. When a framework exposes a tuning option, users reasonably expect the option to change the system. A setting that is accepted but has no effect is worse than a missing setting because it creates false confidence.

That was the problem behind [CAMEL-27786](https://issues.apache.org/jira/browse/CAMEL-27786). The `camel-kafka-share` component exposed `maxPartitionFetchBytes`, which maps to Kafka's `max.partition.fetch.bytes`. The Kafka 4.4.0 share consumer read the value into its configuration object but did not use it when building a fetch request.

I addressed the issue in [Apache Camel pull request #32192](https://github.com/apache/camel/pull/32192). The merged change deprecates the ineffective option, directs users to the limits that actually participate in share fetches and preserves runtime compatibility for existing routes.

This was not a runtime bug fix. It was a correction to Camel's configuration contract.

<nav class="article-toc" aria-label="Article contents">
  <p>In this article</p>
  <ol>
    <li><a href="#what-the-option-promised">What the option promised</a></li>
    <li><a href="#following-the-value">Following the value through Kafka</a></li>
    <li><a href="#why-this-matters">Why an ineffective option matters</a></li>
    <li><a href="#the-compatible-fix">The compatible fix in Camel</a></li>
    <li><a href="#testing-the-contract">Testing the contract</a></li>
    <li><a href="#what-users-should-change">What Camel users should change</a></li>
    <li><a href="#review-and-release">Review, CI and release status</a></li>
  </ol>
</nav>

## What the option promised {#what-the-option-promised}

`max.partition.fetch.bytes` is familiar to users of Kafka's classic consumer. It describes a per-partition byte limit for data returned by the broker. Camel exposed that setting on the Kafka share component as `maxPartitionFetchBytes`, with a default value of 1 MiB.

A route could therefore include a URI like this:

```java
from("kafka-share:orders"
        + "?brokers=localhost:9092"
        + "&groupId=order-workers"
        + "&maxPartitionFetchBytes=1048576")
    .to("bean:orderProcessor");
```

The URI is valid. Camel accepts the option and includes it in the properties used to create Kafka's share consumer. There is no parsing error and no startup warning in versions before this change.

The problem appears one layer deeper. Accepting a value is not the same as using it.

## Following the value through Kafka {#following-the-value}

The investigation required tracing the setting across the boundary between Camel and the Kafka client.

Camel's `KafkaShareConfiguration.createShareConsumerProperties()` forwards the value under Kafka's `MAX_PARTITION_FETCH_BYTES_CONFIG` key. Kafka then creates a `ShareFetchConfig` and stores the property in a field named `fetchSize`.

At this point the path looks healthy:

```text
Camel maxPartitionFetchBytes
    -> Kafka max.partition.fetch.bytes
    -> ShareFetchConfig.fetchSize
```

The next step tells the real story. In Kafka 4.4.0, `ShareSessionHandler.newShareFetchBuilder()` creates the request with values for:

- maximum wait time
- minimum response bytes
- maximum response bytes
- maximum records
- batch size
- share acquire mode

It does not pass `ShareFetchConfig.fetchSize` to `ShareFetchRequest.Builder.forConsumer()`.

The field is initialized and appears in `toString()`, but it does not shape the outgoing share fetch. For this client path, the effective limits are the request-wide `fetch.max.bytes` value and the record limit represented by `max.poll.records`.

{% include figure.html path="/assets/img/blog/apache-camel-kafka-share-option/fetch-path.svg" alt="Architecture diagram showing maxPartitionFetchBytes ending at an unused Kafka ShareFetchConfig field while fetchMaxBytes and maxPollRecords flow into ShareFetchRequest" caption="The value crosses the Camel boundary and reaches Kafka configuration, but the share request builder never receives it. The deprecation makes that hidden boundary visible to users." zoomable=true %}

This distinction matters because the share consumer is not just the classic consumer with a different group name. It implements the share-group protocol introduced through KIP-932 and builds `ShareFetchRequest` messages through a separate internal path.

The option name and the successful startup made the configuration look operational. Source tracing showed that it was not.

## Why an ineffective option matters {#why-this-matters}

An unused configuration property does not throw an exception. That is exactly why it can survive unnoticed.

Imagine an operator who wants to reduce the amount of data returned for each partition. They lower `maxPartitionFetchBytes`, deploy the route and see that the application starts normally. When memory usage or fetch size remains unchanged, several misleading explanations are possible: the broker ignored the client, the property binding failed or the new value was too conservative to observe.

None of those explanations identifies the actual problem. The share request never carried the per-partition value.

The cost is more than confusion. Ineffective tuning can produce:

- false confidence during capacity planning
- wasted time during incident response
- configuration drift across environments
- documentation that describes behavior the runtime does not provide
- tests that validate property binding while missing actual request behavior

For an integration framework, metadata also feeds generated documentation, endpoint tooling and Java DSL builders. A misleading option therefore spreads beyond one Java field.

<div class="article-callout">
  <strong>The key diagnostic question</strong>
  <p>Do not stop after confirming that a configuration value was parsed. Trace whether the value reaches the protocol message or runtime branch that is supposed to enforce it.</p>
</div>

## The compatible fix in Camel {#the-compatible-fix}

There were two obvious choices. Camel could stop forwarding the property immediately or it could deprecate the option while preserving the existing property path.

I chose the second approach. Removing the value at once would change observable configuration behavior in a regular 4.x release. Deprecation gives users a clear migration path without introducing a surprise.

The source field, getter and setter now carry Java's deprecation marker with `since = "4.25"`. Camel metadata includes a specific deprecation note:

```java
@Metadata(deprecationNote =
        "The share consumer does not use max.partition.fetch.bytes. "
        + "Use fetchMaxBytes and maxPollRecords instead.")
@Deprecated(since = "4.25")
private Integer maxPartitionFetchBytes = 1048576;
```

The description also begins with `Deprecated:` so the status is clear in generated reference material. The generated component catalog and endpoint metadata mark the option as deprecated. The generated component DSL and endpoint DSL methods do the same.

The option remains accepted and Camel still places its value in the Kafka consumer properties. Since Kafka was already ignoring that field for share fetch construction, keeping the forwarding step means the change does not alter runtime fetch behavior.

That boundary was important enough to document in the Camel 4.25 upgrade guide:

```text
Existing route -> option is still accepted -> value is still forwarded
               -> share fetch behavior remains unchanged
```

The result is a narrow change with a clear purpose. Tooling tells the truth and existing routes continue to start.

## Testing the contract {#testing-the-contract}

I added two tests to `KafkaShareConfigurationTest`. They cover both sides of the compatibility decision.

The first test inspects the field and accessors. It verifies that the field, getter and setter are deprecated. It also checks that the metadata points users toward `fetchMaxBytes` and `maxPollRecords` and that the option description visibly starts with `Deprecated:`.

A focused version of that check looks like this:

```java
Field field = KafkaShareConfiguration.class
        .getDeclaredField("maxPartitionFetchBytes");

assertThat(field.isAnnotationPresent(Deprecated.class)).isTrue();
assertThat(field.getAnnotation(Metadata.class).deprecationNote())
        .contains("fetchMaxBytes")
        .contains("maxPollRecords");
```

The second test protects compatibility. It sets a non-default value, creates the Kafka client properties and confirms that Camel still forwards the same value:

```java
KafkaShareConfiguration configuration = configuration();
configuration.setMaxPartitionFetchBytes(2048);

Properties properties = configuration.createShareConsumerProperties();

assertThat(properties).containsEntry(
        ConsumerConfig.MAX_PARTITION_FETCH_BYTES_CONFIG,
        2048);
```

Those tests deliberately do not claim that Kafka applies the property. The first checks the new public contract. The second checks that deprecation did not turn into an accidental behavior change inside Camel.

The change also updates all generated surfaces that users and tools can encounter:

| Surface | Result |
| --- | --- |
| Java configuration field and accessors | Deprecated since Camel 4.25 |
| Component and endpoint JSON metadata | `deprecated: true` with a migration note |
| Component DSL | Builder method marked deprecated |
| Endpoint DSL | Integer and String builder methods marked deprecated |
| Camel 4.25 upgrade guide | Explains the no-op behavior and replacement controls |

This is important in Camel because the Java model is only one representation of a component's contract.

## What Camel users should change {#what-users-should-change}

If a `camel-kafka-share` route sets `maxPartitionFetchBytes`, remove that option. Use `fetchMaxBytes` to control the request-wide byte ceiling and `maxPollRecords` to control the number of records returned by a poll.

For example:

```java
from("kafka-share:orders"
        + "?brokers=localhost:9092"
        + "&groupId=order-workers"
        + "&fetchMaxBytes=52428800"
        + "&maxPollRecords=500")
    .to("bean:orderProcessor");
```

The two settings answer different questions:

- `fetchMaxBytes` limits the maximum data returned for a fetch request
- `maxPollRecords` limits the number of records returned from one `poll()` call, subject to the component's documented acquire-mode behavior

They are not perfect one-for-one replacements for a per-partition byte ceiling. That ceiling is precisely what the Kafka 4.4.0 share-consumer path does not apply. The correct migration is to tune the controls the request actually carries and then observe record sizes, poll duration and memory use under a representative workload.

Users do not need an emergency code change. The deprecated property did not affect share fetch behavior before the PR and deprecation does not change that behavior. The value of the change is accuracy: a future maintainer will no longer assume that changing this option produces a per-partition limit.

## Review, CI and release status {#review-and-release}

The pull request changed seven files with 76 additions and 17 deletions. It was reviewed and approved by Apache Camel maintainers Claus Ibsen and Federico Mariani. Both reviews independently checked the Kafka client path and confirmed that the stored `fetchSize` value was not used to construct the share fetch request.

GitHub Actions completed the applicable build, Java 21 build, license check and dependency review successfully. The pull request also reported 1,042 passing tests for the `camel-kafka-share` module.

The contribution was merged into Apache Camel's `main` branch on December 20, 2026 as merge commit [`621cfc523955ed567357b2d9790cbc18f42cc0f0`](https://github.com/apache/camel/commit/621cfc523955ed567357b2d9790cbc18f42cc0f0).

CAMEL-27786 targets Apache Camel 4.25.0. As of December 20, 2026, the latest published Camel release is 4.24.0 and the Camel project plans 4.25.0 for January 2027. The deprecation is therefore merged but not yet available in a released artifact.

This contribution is small in line count but useful in practice. It removes a false tuning signal from a widely used integration framework without forcing a runtime change on existing applications. More importantly, it leaves the configuration model in a state where the documentation, generated tooling and client behavior tell the same story.

## Project links

- [Apache Camel issue CAMEL-27786](https://issues.apache.org/jira/browse/CAMEL-27786)
- [Apache Camel pull request #32192](https://github.com/apache/camel/pull/32192)
- [Merged commit](https://github.com/apache/camel/commit/621cfc523955ed567357b2d9790cbc18f42cc0f0)
- [Kafka 4.4.0 `ShareFetchConfig`](https://github.com/apache/kafka/blob/4.4.0/clients/src/main/java/org/apache/kafka/clients/consumer/internals/ShareFetchConfig.java)
- [Kafka 4.4.0 `ShareSessionHandler`](https://github.com/apache/kafka/blob/4.4.0/clients/src/main/java/org/apache/kafka/clients/consumer/internals/ShareSessionHandler.java)
- [KIP-932: Queues for Kafka](https://cwiki.apache.org/confluence/display/KAFKA/KIP-932%3A+Queues+for+Kafka)
- [Apache Camel releases](https://camel.apache.org/releases/)
