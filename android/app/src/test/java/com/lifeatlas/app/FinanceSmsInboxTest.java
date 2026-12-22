package com.lifeatlas.app;
import org.junit.Test;
import static org.junit.Assert.*;
public class FinanceSmsInboxTest {
    @Test public void delayedDeliveryPrefersTheOriginalSendTime() {
        assertEquals(100L, FinanceSmsInbox.messageTimestamp(100L,200L));
        assertEquals(200L, FinanceSmsInbox.messageTimestamp(0L,200L));
    }
    @Test public void scanNeverReopensHistoryBeforeFreshStart() {
        long start=100000000L, day=86400000L;
        assertEquals(start, FinanceSmsInbox.scanFloor(start,0,start+day));
        assertEquals(start, FinanceSmsInbox.scanFloor(start,start+1000,start+day));
        assertEquals(start+day, FinanceSmsInbox.scanFloor(start,start+2*day,start+3*day));
    }
    @Test public void aClockRollbackRewindsToFreshStartInsteadOfSkippingMessages() {
        assertEquals(100L, FinanceSmsInbox.scanFloor(100L,1000L,500L));
    }
}
