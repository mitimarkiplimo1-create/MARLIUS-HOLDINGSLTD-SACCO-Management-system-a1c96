CREATE TABLE "attendance" (
	"member_id" uuid,
	"group_id" uuid NOT NULL,
	"month" text,
	"status" text,
	"notes" text DEFAULT '' NOT NULL,
	"updated_by" text,
	CONSTRAINT "attendance_pkey" PRIMARY KEY("member_id","month"),
	CONSTRAINT "attendance_status_valid" CHECK ("status" in ('present', 'absent'))
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigserial PRIMARY KEY,
	"group_id" uuid,
	"actor_id" text,
	"action" text NOT NULL,
	"details" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "group_staff" (
	"group_id" uuid,
	"staff_id" text,
	"assigned_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_staff_pkey" PRIMARY KEY("group_id","staff_id")
);
--> statement-breakpoint
CREATE TABLE "sacco_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"code" text NOT NULL UNIQUE,
	"name" text NOT NULL UNIQUE,
	"description" text DEFAULT '' NOT NULL,
	"loan_rate" numeric(7,4) DEFAULT '0.015' NOT NULL,
	"advance_rate" numeric(7,4) DEFAULT '0.1' NOT NULL,
	"rounding_step" integer DEFAULT 5 NOT NULL,
	"rf_amount" numeric(14,2) DEFAULT '30' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "loan_guarantors" (
	"loan_id" uuid,
	"member_id" uuid,
	"amount" numeric(14,2) DEFAULT '0' NOT NULL,
	CONSTRAINT "loan_guarantors_pkey" PRIMARY KEY("loan_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"group_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"entry_date" date NOT NULL,
	"month" text NOT NULL,
	"cash" numeric(14,2) DEFAULT '0' NOT NULL,
	"non_cash" numeric(14,2) DEFAULT '0' NOT NULL,
	"charges" numeric(14,2) DEFAULT '0' NOT NULL,
	"registration" numeric(14,2) DEFAULT '0' NOT NULL,
	"rf" numeric(14,2) DEFAULT '0' NOT NULL,
	"fines" numeric(14,2) DEFAULT '0' NOT NULL,
	"interest" numeric(14,2) DEFAULT '0' NOT NULL,
	"principal" numeric(14,2) DEFAULT '0' NOT NULL,
	"advance_repaid" numeric(14,2) DEFAULT '0' NOT NULL,
	"shares" numeric(14,2) DEFAULT '0' NOT NULL,
	"adjustment" numeric(14,2) DEFAULT '0' NOT NULL,
	"withdrawal" numeric(14,2) DEFAULT '0' NOT NULL,
	"loan_issued" numeric(14,2) DEFAULT '0' NOT NULL,
	"advance_issued" numeric(14,2) DEFAULT '0' NOT NULL,
	"advance_charge" numeric(14,2) DEFAULT '0' NOT NULL,
	"opening_shares" numeric(14,2) DEFAULT '0' NOT NULL,
	"opening_loan" numeric(14,2) DEFAULT '0' NOT NULL,
	"opening_advance" numeric(14,2) DEFAULT '0' NOT NULL,
	"method" text,
	"reference" text,
	"notes" text DEFAULT '' NOT NULL,
	"loan_id" uuid,
	"batch_id" uuid,
	"recorded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by" text,
	"void_reason" text,
	CONSTRAINT "ledger_kind_valid" CHECK ("kind" in ('opening', 'payment', 'withdrawal', 'bonus', 'correction', 'loan_issue', 'advance_issue', 'advance_charge')),
	CONSTRAINT "ledger_payment_balances" CHECK ("cash" + "non_cash" - "charges" = "registration" + "rf" + "fines" + "interest" + "principal" + "advance_repaid" + "shares"),
	CONSTRAINT "ledger_not_negative" CHECK (least("cash", "non_cash", "charges", "registration", "rf", "fines", "interest", "principal", "advance_repaid", "shares", "withdrawal", "loan_issued", "advance_issued", "advance_charge", "opening_shares", "opening_loan", "opening_advance") >= 0),
	CONSTRAINT "ledger_month_matches_date" CHECK ("month" = to_char("entry_date", 'YYYY-MM'))
);
--> statement-breakpoint
CREATE TABLE "loans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"group_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"principal" numeric(14,2) NOT NULL,
	"monthly_rate" numeric(7,4) NOT NULL,
	"term_months" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"applied_on" date NOT NULL,
	"issued_on" date,
	"created_by" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"completed_entry_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "loans_status_valid" CHECK ("status" in ('pending', 'approved', 'disbursed', 'completed', 'rejected')),
	CONSTRAINT "loans_multiple_of_5000" CHECK ("principal" > 0 and mod("principal", 5000) = 0),
	CONSTRAINT "loans_term_valid" CHECK (("principal" = 5000 and "term_months" = 15) or ("principal" between 10000 and 30000 and "term_months" = 20) or ("principal" = 35000 and "term_months" = 24) or ("principal" >= 40000 and "term_months" = 25))
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"group_id" uuid NOT NULL,
	"account_no" text NOT NULL,
	"full_name" text NOT NULL,
	"national_id" text,
	"phone" text,
	"joined_on" date NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "members_group_account_unique" UNIQUE("group_id","account_no"),
	CONSTRAINT "members_id_group_unique" UNIQUE("id","group_id"),
	CONSTRAINT "members_status_valid" CHECK ("status" in ('active', 'inactive'))
);
--> statement-breakpoint
CREATE TABLE "month_forms" (
	"group_id" uuid,
	"month" text,
	"officer_name" text DEFAULT '' NOT NULL,
	"form_no" text DEFAULT '' NOT NULL,
	"form_date" text DEFAULT '' NOT NULL,
	"next_date" text DEFAULT '' NOT NULL,
	"next_time" text DEFAULT '' NOT NULL,
	"next_venue" text DEFAULT '' NOT NULL,
	"next_route" text DEFAULT '' NOT NULL,
	"next_stage" text DEFAULT '' NOT NULL,
	"next_landmark" text DEFAULT '' NOT NULL,
	CONSTRAINT "month_forms_pkey" PRIMARY KEY("group_id","month")
);
--> statement-breakpoint
CREATE TABLE "staff" (
	"id" text PRIMARY KEY,
	"email" text NOT NULL,
	"full_name" text DEFAULT '' NOT NULL,
	"role" text DEFAULT 'staff' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_role_valid" CHECK ("role" in ('admin', 'staff'))
);
--> statement-breakpoint
CREATE INDEX "attendance_group_month_idx" ON "attendance" ("group_id","month");--> statement-breakpoint
CREATE INDEX "audit_group_time_idx" ON "audit_log" ("group_id","created_at");--> statement-breakpoint
CREATE INDEX "group_staff_staff_idx" ON "group_staff" ("staff_id");--> statement-breakpoint
CREATE INDEX "ledger_group_month_idx" ON "ledger" ("group_id","month");--> statement-breakpoint
CREATE INDEX "ledger_member_idx" ON "ledger" ("member_id","entry_date");--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_mpesa_once" ON "ledger" ("member_id","reference") WHERE "method" = 'mpesa' and "voided_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_advance_charge_once" ON "ledger" ("member_id","month") WHERE "kind" = 'advance_charge' and "voided_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_opening_once" ON "ledger" ("member_id") WHERE "kind" = 'opening' and "voided_at" is null;--> statement-breakpoint
CREATE INDEX "loans_group_status_idx" ON "loans" ("group_id","status");--> statement-breakpoint
CREATE INDEX "loans_member_idx" ON "loans" ("member_id");--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_updated_by_staff_id_fkey" FOREIGN KEY ("updated_by") REFERENCES "staff"("id");--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_member_group_fk" FOREIGN KEY ("member_id","group_id") REFERENCES "members"("id","group_id");--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_group_id_sacco_groups_id_fkey" FOREIGN KEY ("group_id") REFERENCES "sacco_groups"("id");--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_staff_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "staff"("id");--> statement-breakpoint
ALTER TABLE "group_staff" ADD CONSTRAINT "group_staff_group_id_sacco_groups_id_fkey" FOREIGN KEY ("group_id") REFERENCES "sacco_groups"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "group_staff" ADD CONSTRAINT "group_staff_staff_id_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "group_staff" ADD CONSTRAINT "group_staff_assigned_by_staff_id_fkey" FOREIGN KEY ("assigned_by") REFERENCES "staff"("id");--> statement-breakpoint
ALTER TABLE "loan_guarantors" ADD CONSTRAINT "loan_guarantors_loan_id_loans_id_fkey" FOREIGN KEY ("loan_id") REFERENCES "loans"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "loan_guarantors" ADD CONSTRAINT "loan_guarantors_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");--> statement-breakpoint
ALTER TABLE "ledger" ADD CONSTRAINT "ledger_group_id_sacco_groups_id_fkey" FOREIGN KEY ("group_id") REFERENCES "sacco_groups"("id");--> statement-breakpoint
ALTER TABLE "ledger" ADD CONSTRAINT "ledger_recorded_by_staff_id_fkey" FOREIGN KEY ("recorded_by") REFERENCES "staff"("id");--> statement-breakpoint
ALTER TABLE "ledger" ADD CONSTRAINT "ledger_voided_by_staff_id_fkey" FOREIGN KEY ("voided_by") REFERENCES "staff"("id");--> statement-breakpoint
ALTER TABLE "ledger" ADD CONSTRAINT "ledger_member_group_fk" FOREIGN KEY ("member_id","group_id") REFERENCES "members"("id","group_id");--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_group_id_sacco_groups_id_fkey" FOREIGN KEY ("group_id") REFERENCES "sacco_groups"("id");--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_created_by_staff_id_fkey" FOREIGN KEY ("created_by") REFERENCES "staff"("id");--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_decided_by_staff_id_fkey" FOREIGN KEY ("decided_by") REFERENCES "staff"("id");--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_member_group_fk" FOREIGN KEY ("member_id","group_id") REFERENCES "members"("id","group_id");--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_group_id_sacco_groups_id_fkey" FOREIGN KEY ("group_id") REFERENCES "sacco_groups"("id");--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_created_by_staff_id_fkey" FOREIGN KEY ("created_by") REFERENCES "staff"("id");--> statement-breakpoint
ALTER TABLE "month_forms" ADD CONSTRAINT "month_forms_group_id_sacco_groups_id_fkey" FOREIGN KEY ("group_id") REFERENCES "sacco_groups"("id");