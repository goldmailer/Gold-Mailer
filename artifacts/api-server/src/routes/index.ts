import emailSettingsRouter from "./email-settings";
import webhooksRouter from "./webhooks";
import postbacksRouter from "./postbacks";
import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import userRouter from "./user";
import cardsRouter from "./cards";
import transactionsRouter from "./transactions";
import adminRouter from "./admin";
import supportRouter from "./support";
import tasksRouter from "./tasks";
import referralRouter from "./referral";
import inboxRouter from "./inbox";
import smsRouter from "./sms";
import settingsRouter from "./settings";
import marketplaceRouter from "./marketplace";
import publicRouter from "./public";
import surveysRouter from "./surveys";
import currencyRouter from "./currency";
import discoverRouter from "./discover";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(userRouter);
router.use(cardsRouter);
router.use(transactionsRouter);
router.use(adminRouter);
router.use(supportRouter);
router.use(tasksRouter);
router.use(referralRouter);
router.use(inboxRouter);
router.use(smsRouter);
router.use(settingsRouter);
router.use(emailSettingsRouter);
router.use(marketplaceRouter);
router.use(publicRouter);
router.use(postbacksRouter);
router.use(surveysRouter);
router.use(currencyRouter);
router.use(discoverRouter);
router.use("/api", discoverRouter);

router.use(webhooksRouter);

export default router;
