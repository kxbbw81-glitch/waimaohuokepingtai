import { PLAN_ORDER, PLANS, FEATURES, planView } from "../services/planService.js";
import { userRepository } from "../repositories/userRepository.js";
import { ok } from "../utils/respond.js";

// 公开三档配置：套餐页从这里渲染，不再写死文案。
export const planController = {
  list(req, res) {
    ok(res, {
      plans: PLAN_ORDER.map((key) => {
        const plan = PLANS[key];
        return {
          key: plan.key,
          name: plan.name,
          price: plan.price,
          rank: plan.rank,
          tagline: plan.tagline,
          highlight: plan.highlight,
          supportDesc: plan.supportDesc,
          quotas: plan.quotas
        };
      }),
      features: Object.fromEntries(Object.entries(FEATURES).map(([key, value]) => [
        key, { label: value.label, minPlan: value.minPlan, maxPlan: value.maxPlan || null }
      ]))
    });
  },
  me(req, res) {
    ok(res, { plan: planView(userRepository.findById(req.auth.id)) });
  }
};
