---
layout: post
title: "Making Silent Share-Consumer Commit Failures Visible in Spring Kafka"
description: "Spring Kafka’s default share-consumer path discarded per-partition commitSync() failures. This is how I fixed the visibility gap, tested it and contributed the change upstream."
date: 2026-12-09 16:30:00 -0800
author: Karan Kumar Ratra
image: /assets/img/blog/spring-kafka-sync-commit-failures/cover.png
og_image: /assets/img/blog/spring-kafka-sync-commit-failures/cover.png
image_alt: "Architecture illustration showing Kafka share consumers returning per-partition synchronous commit results and routing a failed partition to an operational error log"
image_caption: "A synchronous share acknowledgement can return success for one partition and a failure for another. The contribution makes the failed result visible without changing delivery behavior."
categories: [open-source, distributed-systems]
tags: [spring-kafka, apache-kafka, java, kafka-queues, observability]
featured: true
zoomable: true
disclosure: "This article describes my contribution to the open-source Spring for Apache Kafka project. The issue, pull request, commits, tests and release status linked here are public project records."
---

A Kafka consumer can finish its listener code and still fail to commit the acknowledgement for the record it processed. The acknowledgement is not durable when that happens and the record may be delivered again. In one common Spring Kafka share-consumer configuration, this failure left no error log at all.

The problem was specific to one path. `ShareKafkaMessageListenerContainer` used `ShareConsumer.commitSync()` by default. The Kafka client reported a failed acknowledgement for an individual partition in the method’s return value instead of throwing it. The container caught thrown exceptions but discarded that returned map.

I addressed the gap reported in [Spring Kafka issue #5012](https://github.com/spring-projects/spring-kafka/issues/5012) through [pull request #5017](https://github.com/spring-projects/spring-kafka/pull/5017). The merged change logs each failed partition when the application has not configured its own `AcknowledgementCommitCallback`. It does not retry the commit, prevent redelivery or change acknowledgement semantics. Its job is to make the failure visible.

**Who is affected:** applications using `ShareKafkaMessageListenerContainer` with synchronous commits and no `AcknowledgementCommitCallback`, which is the default. A failed acknowledgement could lead to redelivery with no error logged. The fix logs the failed partition and exception. It does not prevent redelivery.

<nav class="article-toc" aria-label="Article contents">
  <p>In this article</p>
  <ol>
    <li><a href="#share-groups-change-the-unit-of-work">Share groups change the unit of work</a></li>
    <li><a href="#two-failure-channels">Two failure channels</a></li>
    <li><a href="#the-discarded-result">The discarded result</a></li>
    <li><a href="#reproducing-lock-expiry">Reproducing lock expiry</a></li>
    <li><a href="#the-reporting-rule">The reporting rule</a></li>
    <li><a href="#testing-the-boundaries">Testing the boundaries</a></li>
    <li><a href="#verification-and-review">Verification and review</a></li>
    <li><a href="#what-to-watch-after-upgrading">What to watch after upgrading</a></li>
  </ol>
</nav>

## Share groups change the unit of work {#share-groups-change-the-unit-of-work}

Classic Kafka consumer groups assign a partition to one group member at a time. The partition is the unit of parallelism and committed offsets represent progress through it.

[KIP-932, Queues for Kafka](https://cwiki.apache.org/confluence/display/KAFKA/KIP-932%3A+Queues+for+Kafka), adds share groups for queue-style workloads. Multiple consumers can cooperatively process records from the same partitions and records are acknowledged individually. Consumer concurrency can then exceed the partition count when the records are independent work items.

The broker gives an acquired record a time-limited lock. While the lock is valid, the consumer can acknowledge the record as:

- `ACCEPT`, when processing succeeded;
- `RELEASE`, when the record should be available again;
- `REJECT`, when the record should not be delivered again; or
- `RENEW`, to extend the acquisition lock.

Spring Kafka exposes this model through `ShareKafkaMessageListenerContainer`. The listener records acknowledgements and the container commits them after listener processing. The default is synchronous: `syncShareCommits=true`. The default `AcknowledgementCommitCallback` is `null`.

Together, those defaults select the path that had the visibility gap.

## Two failure channels in one client API {#two-failure-channels}

The behavior comes from the contract of Kafka’s `ShareConsumer`:

```java
Map<TopicIdPartition, Optional<KafkaException>> commitSync();

void commitAsync();

void setAcknowledgementCommitCallback(
        AcknowledgementCommitCallback callback);
```

`commitSync()` blocks. It can throw for an unrecoverable call-level error, but a failure for one topic-partition is represented inside the returned map. `Optional.empty()` means that partition succeeded; an `Optional` containing a `KafkaException` means it failed.

`commitAsync()` has no result value. Completion is reported through `AcknowledgementCommitCallback` instead.

It is tempting to reduce this to “sync throws, async calls back.” That description misses part of the synchronous contract. A sync commit can report failure through a thrown exception or through the per-partition result map.

## The discarded result {#the-discarded-result}

Before the fix, the acknowledgement commit method looked like this:

```java
private void commitAcknowledgments() {
    try {
        if (this.syncShareCommits) {
            this.consumer.commitSync();
        }
        else {
            this.consumer.commitAsync();
        }
    }
    catch (Exception e) {
        this.logger.error(e, "Failed to commit acknowledgments");
    }
}
```

The catch block handled an exception that escaped `commitSync()`. It could not handle a partition failure returned as a value in the map because the code never read the map.

The result depended on how the container was configured:

| Configuration | Failure visibility before the fix |
| --- | --- |
| Sync commits with no callback (the default) | No container WARN or ERROR for a returned partition failure |
| Async commits, no user callback | Existing default callback logged `Async acknowledgement commit failed` |
| Sync commits with a user callback | The callback received the exception |

The acquisition-lock renewal path in the same class already inspected its result map. The problem was limited to the acknowledgement-commit path.

## Reproducing the lock-expiry case {#reproducing-lock-expiry}

Mostafa Tavassoli reported the bug, identified the discarded result and published a [standalone reproducer](https://github.com/mosTavassoli/spring-kafka-share-silent-ack-repro). The reproducer uses a simple timing mismatch to trigger the failure:

1. Create one topic with one partition and one record.
2. Use `ShareAckMode.EXPLICIT` with automatic lock renewal disabled.
3. Configure a three-second record lock.
4. Make the listener take five seconds.
5. Acknowledge with `ACCEPT` after the lock has expired.

The broker rejects the acknowledgement with `InvalidRecordStateException` and the record is delivered again. The redelivery is expected. What was missing was an explanation from the default container path.

The reproducer runs with Java 21, Maven and Docker:

```bash
git clone https://github.com/mosTavassoli/spring-kafka-share-silent-ack-repro.git
cd spring-kafka-share-silent-ack-repro
mvn test
```

Against Spring Kafka 4.2.0, the default-sync case observed delivery counts `1, 2, 3` and captured no WARN or ERROR from Spring Kafka or the Kafka client. Async mode logged the failure. The configured callback also received the failure.

### Released-version comparison

I ran the same reproducer against the released 4.2.0 and 4.2.1 artifacts with Java 21 and the Kafka 4.4.0 Testcontainers broker. The only project change between runs was the `spring-kafka` dependency version.

On 4.2.0, the default synchronous path redelivered the record three times but wrote no error:

```text
REPRO RESULT default-sync: listener delivery counts [1, 2, 3]; WARN/ERROR log events: 0; callback errors: []
```

On 4.2.1, the same path logged the failed partition and the exception. This pair appeared once for each of the three failed acknowledgements:

```text
SPRINGLOG ERROR [default-sync-C-1] o.s.k.l.ShareKafkaMessageListenerContainer - Sync acknowledgement commit failed for partition: OHtVoSvuTaaijq1vhxLV1Q:repro-9c98c2c8-4db6-43ab-8955-cc72ea74fa04-0
org.apache.kafka.common.errors.InvalidRecordStateException: The record state is invalid. The acknowledgement of delivery could not be completed.
REPRO RESULT default-sync: listener delivery counts [1, 2, 3]; WARN/ERROR log events: 3; callback errors: []
```

The topic ID and generated topic name change on every run. The important comparison is stable: the delivery count remains `[1, 2, 3]` while the error count changes from zero to three. The reproducer's 4.2.0 assertion expects silence, so that assertion fails on 4.2.1 when it sees the new logs. That failure confirms the old assertion no longer describes the released behavior.

<div class="article-callout">
  <strong>The behavioral boundary</strong>
  <p>The record was already being redelivered because its acknowledgement failed. The contribution does not alter that outcome. It adds the missing diagnostic signal.</p>
</div>

## The reporting rule {#the-reporting-rule}

The fix reads the value that the client already returns. It also makes sure the failure is reported through only one path:

```java
this.reportSyncCommitFailures =
        this.syncShareCommits && callback == null;
```

When synchronous commits are enabled without a callback, the container reports returned failures. If the application supplies a callback, that callback becomes the error channel. The container does not write a second error for the same failure.

The merged commit method is concise:

```java
private void commitAcknowledgments() {
    try {
        if (this.syncShareCommits) {
            logSyncAcknowledgementFailures(
                    this.consumer.commitSync());
        }
        else {
            this.consumer.commitAsync();
        }
    }
    catch (Exception e) {
        this.logger.error(e,
                "Failed to commit acknowledgments");
    }
}

private void logSyncAcknowledgementFailures(
        Map<TopicIdPartition,
                Optional<KafkaException>> result) {

    if (!this.reportSyncCommitFailures) {
        return;
    }

    result.forEach((partition, error) ->
            error.ifPresent(ex -> this.logger.error(ex,
                    () -> "Sync acknowledgement commit failed "
                            + "for partition: " + partition)));
}
```

The method skips successful partitions. For each failed partition, it attaches the exception to the error event and includes the failing `TopicIdPartition` in the message. Thrown exceptions retain the existing `Failed to commit acknowledgments` path. Async behavior remains unchanged.

{% include figure.html path="/assets/img/blog/spring-kafka-sync-commit-failures/commit-path.svg" alt="Flow diagram of synchronous and asynchronous share acknowledgement reporting paths in Spring Kafka" caption="The new behavior is limited to the default synchronous path without a callback. Callback ownership, async reporting and thrown-exception handling remain unchanged." zoomable=true %}

## Testing the boundaries, not only the new line {#testing-the-boundaries}

I added two unit tests to `ShareKafkaMessageListenerContainerUnitTests`.

The first test returns a map with one failed partition and one successful partition. It checks that the logger receives the failed exception and partition while the successful partition is absent from the message. It also checks that the default synchronous path still registers no callback.

The second test configures an `AcknowledgementCommitCallback` and returns a failed partition. It checks that the container does not emit the same error and that the callback is registered on the consumer.

The tests spy the consumer’s `LogAccessor`. The first mocked `poll()` waits on a latch until that spy is installed, avoiding a race where the commit could occur before log observation was ready. This approach came from review feedback and replaced an earlier custom Log4j appender, keeping the test aligned with existing project patterns and avoiding an extra test dependency.

I also updated the reference guide. It now explains that `commitSync()` returns single-partition failures. The container logs them when no callback is configured. A configured callback remains the reporting channel for both sync and async commits.

## Verification and review {#verification-and-review}

The change was exercised at three levels:

| Environment | Verification | Attribution |
| --- | --- | --- |
| Windows 11, Java 21, Kafka 4.4.0 | Standalone reproducer emitted three new sync ERROR logs; callback did not double-log; async was unchanged | Mostafa Tavassoli |
| Linux via Colima/Docker, Java 21 | Reproducer against `4.2.1-SNAPSHOT`; 63 share-container unit tests passed in `eclipse-temurin:21` | My verification |
| macOS arm64, Java 21 | New sync-failure unit tests passed | My verification |

One reproducer result can look confusing at first. Its default-sync test asserts the old silence, so that test fails against the fixed build when it sees three ERROR events. That assertion failure is the expected result. Delivery counts remain `[1, 2, 3]`, which confirms that the change reports the failure without changing redelivery.

Oleksii Fenin reviewed the design and suggested the `LogAccessor` test approach and the simplified boolean assignment. Soby Chacko added final maintainer polish, including removal of an unnecessary null guard and a 4.2-only what’s-new entry, then merged the pull request on December 9, 2026.

The final change landed on `main` as [`d06b7d006472389a9a1a8efe7685446687c1cbcb`](https://github.com/spring-projects/spring-kafka/commit/d06b7d006472389a9a1a8efe7685446687c1cbcb). It was also backported to `4.1.x` as [`399745d535aeaf2df29dec88208fde494b580d1d`](https://github.com/spring-projects/spring-kafka/commit/399745d535aeaf2df29dec88208fde494b580d1d), tracked by [backport issue #5059](https://github.com/spring-projects/spring-kafka/issues/5059).

**Update:** This fix is included in [Spring Kafka 4.2.1](https://github.com/spring-projects/spring-kafka/releases/tag/v4.2.1), listed in the bug fixes as GH-5012. It was also backported to the 4.1.x line.

## What to watch after upgrading {#what-to-watch-after-upgrading}

For applications using the default share-container settings, the new operational signal is:

```text
ERROR Sync acknowledgement commit failed for partition: <partition>
```

The attached exception carries the useful diagnosis. `InvalidRecordStateException`, for example, means the acknowledgement could not be completed in the record’s current state, as happens after the acquisition lock has expired.

When this line appears, compare the listener duration with the record-lock duration and lock-renewal settings. Broker leadership changes, authorization failures or connectivity problems may produce different exceptions. The log makes the failure visible. It does not prescribe one recovery action for every cause.

Applications already using `AcknowledgementCommitCallback` continue to receive failures through that callback, without a second sync error from the container. Applications using async commits without a callback continue to receive the existing `Async acknowledgement commit failed for offsets` log.

The contribution intentionally does not:

- retry a failed acknowledgement commit;
- prevent record-lock expiry;
- change `ACCEPT`, `RELEASE`, `REJECT` or `RENEW` semantics;
- add a public API or configuration property;
- change the renewal path that already handled its result; or
- claim that an acknowledgement succeeded when it did not.

The Kafka client already returned the information needed to explain the redelivery. This fix makes sure Spring Kafka carries that information into an error that an operator can see.

## Project links

- [Spring Kafka issue #5012](https://github.com/spring-projects/spring-kafka/issues/5012)
- [Spring Kafka 4.2.1 release notes](https://github.com/spring-projects/spring-kafka/releases/tag/v4.2.1)
- [Pull request #5017](https://github.com/spring-projects/spring-kafka/pull/5017)
- [Merge commit on `main`](https://github.com/spring-projects/spring-kafka/commit/d06b7d006472389a9a1a8efe7685446687c1cbcb)
- [`4.1.x` backport commit](https://github.com/spring-projects/spring-kafka/commit/399745d535aeaf2df29dec88208fde494b580d1d)
- [Backport issue #5059](https://github.com/spring-projects/spring-kafka/issues/5059)
- [Standalone reproducer](https://github.com/mosTavassoli/spring-kafka-share-silent-ack-repro)
- [KIP-932: Queues for Kafka](https://cwiki.apache.org/confluence/display/KAFKA/KIP-932%3A+Queues+for+Kafka)
