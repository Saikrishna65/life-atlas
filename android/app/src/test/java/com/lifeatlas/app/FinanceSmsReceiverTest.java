package com.lifeatlas.app;
import org.junit.Test;
import static org.junit.Assert.*;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
@RunWith(RobolectricTestRunner.class)
public class FinanceSmsReceiverTest {
    @Test public void onlyRegisteredKotakSenderShapeIsEligible() {
        assertTrue(FinanceSmsReceiver.isKotakSender("JD-KOTAKB-S"));
        assertTrue(FinanceSmsReceiver.isKotakSender("VK-KOTAKB"));
        assertFalse(FinanceSmsReceiver.isKotakSender("+919999999999"));
        assertFalse(FinanceSmsReceiver.isKotakSender("KOTAKBANK-FAKE"));
        assertFalse(FinanceSmsReceiver.isKotakSender(null));
        assertTrue(FinanceSmsReceiver.isSupportedSender("JD-KOTAKB-S"));
        for (String sender : new String[]{"AD-HDFCBK-S", "VM-SBIINB", "ICICIB", "AXISBK", "Friend"}) {
            assertFalse(FinanceSmsReceiver.isSupportedSender(sender));
        }
    }
}
