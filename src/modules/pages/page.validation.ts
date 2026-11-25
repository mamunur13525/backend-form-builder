import { z } from "zod";
import {
  addressPageKeys,
  allowedFileTypeValues,
  contactInfoPageKeys,
  countryCodeModes,
  embedProviders,
  meetingProviders,
  pageTypes,
  logicActions,
  logicOperators,
  MAX_MATRIX_COLUMNS,
  MAX_MATRIX_ROWS,
  MAX_PAYMENT_AMOUNT,
  MAX_RATING_VALUE,
  MAX_UPLOAD_SIZE_MB,
  optionsPerRowValues,
  paymentCurrencies,
  ratingStyles,
  SCALE_LOWER_BOUND,
  SCALE_UPPER_BOUND,
  selectionLimitModes,
  sliderSeparatorValues,
} from "../../constants/pageTypes";

const pageTypeEnum = z.enum(pageTypes);

const optionSchema = z.object({
  label: z.string().optional(),
  value: z.string().optional(),
});

const coverImageEditsSchema = z.object({
  crop: z
    .object({
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
      width: z.number().min(1).max(100),
      height: z.number().min(1).max(100),
      aspect: z.string().max(20).optional(),
    })
    .optional(),
  angle: z.number().min(-45).max(45).optional(),
  rotate: z.number().optional(),
  flipH: z.boolean().optional(),
  flipV: z.boolean().optional(),
  contrast: z.number().min(-100).max(100).optional(),
  saturation: z.number().min(-100).max(100).optional(),
  filter: z.string().max(40).optional(),
});

const coverImageSchema = z.object({
  url: z.string().max(2000),
  fileId: z.string().max(100).optional(),
  alt: z.string().max(300).optional(),
  layout: z.enum(["wallpaper", "banner", "top", "bottom", "left", "right"]).optional(),
  mobileLayout: z.enum(["wallpaper", "banner", "top", "bottom"]).optional(),
  brightness: z.number().min(-100).max(100).optional(),
  zoom: z.number().min(50).max(300).optional(),
  focalPoint: z
    .object({
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
    })
    .optional(),
  edits: coverImageEditsSchema.optional(),
});

/** Blank (null) means "no limit" for the character/number bounds. */
const optionalLimit = z.number().int().nonnegative().nullish();

/** Accepts `https://…`, bare hosts like `cal.com/jane`, or an empty string. */
const meetingLinkSchema = z
  .string()
  .max(2000)
  .refine(
    (value) => {
      if (value === "") return true;
      try {
        const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(value)
          ? value
          : `https://${value}`;
        const url = new URL(candidate);
        return url.protocol === "http:" || url.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "link must be a valid URL" }
  );

const validationSchema = z
  .object({
    minLength: optionalLimit,
    maxLength: optionalLimit,
    min: z.number().nullish(),
    max: z.number().nullish(),
    pattern: z.string().optional(),
    message: z.string().max(500).optional(),
  })
  .refine(
    (v) =>
      v.minLength == null || v.maxLength == null || v.minLength <= v.maxLength,
    { message: "minLength cannot be greater than maxLength", path: ["minLength"] }
  )
  .refine((v) => v.min == null || v.max == null || v.min <= v.max, {
    message: "min cannot be greater than max",
    path: ["min"],
  });

const optionsPerRowSchema = z.object({
  desktop: z
    .number()
    .int()
    .refine((n) => (optionsPerRowValues as readonly number[]).includes(n), {
      message: `Must be one of: ${optionsPerRowValues.join(", ")}`,
    })
    .optional(),
  mobile: z
    .number()
    .int()
    .refine((n) => (optionsPerRowValues as readonly number[]).includes(n), {
      message: `Must be one of: ${optionsPerRowValues.join(", ")}`,
    })
    .optional(),
});

const selectionLimitSchema = z
  .object({
    mode: z.enum(selectionLimitModes),
    exact: z.number().int().positive().nullish(),
    min: z.number().int().nonnegative().nullish(),
    max: z.number().int().positive().nullish(),
  })
  .refine((v) => v.mode !== "exact" || v.exact != null, {
    message: "exact is required when mode is 'exact'",
    path: ["exact"],
  })
  .refine((v) => v.mode !== "range" || (v.min != null && v.max != null), {
    message: "min and max are required when mode is 'range'",
    path: ["min"],
  })
  .refine(
    (v) => v.mode !== "range" || v.min == null || v.max == null || v.min <= v.max,
    { message: "min cannot be greater than max", path: ["min"] }
  );

const addressSubPageSchema = z.object({
  key: z.enum(addressPageKeys),
  label: z.string().max(200),
  placeholder: z.string().max(200).optional(),
  required: z.boolean().optional(),
  hidden: z.boolean().optional(),
  order: z.number().int().positive().optional(),
});

const contactInfoSubPageSchema = z.object({
  key: z.enum(contactInfoPageKeys),
  label: z.string().max(200),
  placeholder: z.string().max(200).optional(),
  required: z.boolean().optional(),
  hidden: z.boolean().optional(),
  order: z.number().int().positive().optional(),
});

const matrixEntrySchema = z.object({
  key: z.string().min(1).max(100),
  label: z.string().max(500).optional(),
  order: z.number().int().positive(),
});

const defaultCountrySchema = z
  .object({
    iso2: z.string().max(2).optional(),
    name: z.string().max(100).optional(),
    dialCode: z.string().max(10).optional(),
  })
  .nullish();

const phoneSettingsSchema = z
  .object({
    phoneVerification: z.boolean().optional(),
    countryCodeMode: z.enum(countryCodeModes).optional(),
    defaultCountry: defaultCountrySchema,
  })
  .refine(
    (v) =>
      v.countryCodeMode !== "specific" ||
      Boolean(v.defaultCountry?.iso2 || v.defaultCountry?.dialCode),
    {
      message: "defaultCountry is required when countryCodeMode is 'specific'",
      path: ["defaultCountry"],
    }
  );

const settingsSchema = z
  .object({
    email: z
      .object({
        businessEmailsOnly: z.boolean().optional(),
        emailVerification: z.boolean().optional(),
      })
      .optional(),

    phone: phoneSettingsSchema.optional(),

    statement: z
      .object({
        embedUrl: z.union([z.literal(""), z.string().url()]).optional(),
        embedProvider: z.enum(embedProviders).optional(),
        embedTitle: z.string().max(300).optional(),
      })
      .optional(),

    meeting: z
      .object({
        provider: z.enum(meetingProviders).optional(),
        link: meetingLinkSchema.optional(),
        openerText: z.string().max(200).optional(),
        prefillMappings: z
          .array(
            z.object({
              id: z.string().max(100).optional(),
              sourceKey: z.string().min(1).max(200),
              targetKey: z.string().max(100).optional(),
            })
          )
          .max(50)
          .optional(),
      })
      .optional(),

    choice: z
      .object({
        allowOther: z.boolean().optional(),
        otherLabel: z.string().max(200).optional(),
        horizontalAlign: z.boolean().optional(),
        optionsPerRow: optionsPerRowSchema.optional(),
        hideLabels: z.boolean().optional(),
        selectionLimit: selectionLimitSchema.optional(),
      })
      .optional(),

    address: z
      .object({
        pages: z.array(addressSubPageSchema).max(addressPageKeys.length).optional(),
      })
      .optional(),

    contactInfo: z
      .object({
        pages: z.array(contactInfoSubPageSchema).max(contactInfoPageKeys.length).optional(),
        phone: phoneSettingsSchema.optional(),
      })
      .passthrough()
      .optional(),

    rating: z
      .object({
        style: z.enum(ratingStyles).optional(),
        max: z.number().int().min(2).max(MAX_RATING_VALUE).optional(),
      })
      .optional(),

    opinionScale: z
      .object({
        min: z.number().int().min(SCALE_LOWER_BOUND).max(SCALE_UPPER_BOUND).optional(),
        max: z.number().int().min(SCALE_LOWER_BOUND).max(SCALE_UPPER_BOUND).optional(),
        leftLabel: z.string().max(200).optional(),
        rightLabel: z.string().max(200).optional(),
      })
      .refine((v) => v.min == null || v.max == null || v.min < v.max, {
        message: "min must be less than max",
        path: ["min"],
      })
      .optional(),

    nps: z
      .object({
        leftLabel: z.string().max(200).optional(),
        rightLabel: z.string().max(200).optional(),
        singleRowOnMobile: z.boolean().optional(),
      })
      .optional(),

    slider: z
      .object({
        min: z.number().nullish(),
        max: z.number().nullish(),
        step: z.number().positive().nullish(),
        rangeMode: z.boolean().optional(),
        defaultLow: z.number().nullish(),
        defaultHigh: z.number().nullish(),
        prefix: z.string().max(50).optional(),
        suffix: z.string().max(50).optional(),
        thousandSeparator: z.enum(sliderSeparatorValues).optional(),
      })
      .refine((v) => v.min == null || v.max == null || v.min < v.max, {
        message: "min must be less than max",
        path: ["min"],
      })
      .optional(),

    upload: z
      .object({
        allowMultiple: z.boolean().optional(),
        allowedFileTypes: z
          .array(z.enum(allowedFileTypeValues as [string, ...string[]]))
          .optional(),
        maxFileSizeMb: z.number().positive().max(MAX_UPLOAD_SIZE_MB).optional(),
      })
      .optional(),

    matrix: z
      .object({
        rows: z.array(matrixEntrySchema).max(MAX_MATRIX_ROWS).optional(),
        columns: z.array(matrixEntrySchema).max(MAX_MATRIX_COLUMNS).optional(),
        allowMultiplePerRow: z.boolean().optional(),
      })
      .optional(),

    payment: z
      .object({
        stripeAccountId: z.string().max(100).optional(),
        currency: z.enum(paymentCurrencies).optional(),
        amount: z.number().int().min(0).max(MAX_PAYMENT_AMOUNT).optional(),
        allowInstallments: z.boolean().optional(),
        receiptEmailKey: z.string().max(200).optional(),
      })
      .optional(),
  })
  .passthrough();

const appearanceSchema = z.object({
  width: z.enum(["full", "half"]).optional(),
  icon: z.string().optional(),
  submitButtonText: z.string().optional(),
  submitButtonColor: z.string().optional(),
});

export const createPageSchema = {
  body: z
    .object({
      title: z.string().max(500).optional(),
      description: z.string().max(1000).optional(),
      type: pageTypeEnum.optional(),
      label: z.string().max(500).optional(),
      helperText: z.string().max(500).optional(),
      placeholder: z.string().max(200).optional(),
      required: z.boolean().optional(),
      coverImage: coverImageSchema.nullish(),
      options: z.array(optionSchema).optional(),
      validation: validationSchema.optional(),
      settings: settingsSchema.optional(),
      appearance: appearanceSchema.optional(),
      blocks: z.array(z.any()).optional(),
      questions: z.array(z.any()).optional(),
    })
    .strict(), // Prevent additional pages like 'order' from being passed
  params: z.object({
    formId: z.string().min(1, "Form ID is required"),
  }),
};

export const updatePageSchema = {
  body: z.object({
    title: z.string().max(500).optional(),
    description: z.string().max(1000).optional(),
    type: pageTypeEnum.optional(),
    label: z.string().max(500).optional(),
    helperText: z.string().max(500).optional(),
    placeholder: z.string().max(200).optional(),
    required: z.boolean().optional(),
    coverImage: coverImageSchema.nullish(),
    options: z.array(optionSchema).optional(),
    validation: validationSchema.optional(),
    settings: settingsSchema.optional(),
    appearance: appearanceSchema.optional(),
    blocks: z.array(z.any()).optional(),
    questions: z.array(z.any()).optional(),
  }),
  params: z.object({
    formId: z.string().min(1, "Form ID is required"),
    pageId: z.string().min(1, "Page ID is required"),
  }),
};

export const reorderPagesSchema = {
  body: z.object({
    pageIds: z.array(z.string()).min(1, "At least one page ID is required"),
  }),
  params: z.object({
    formId: z.string().min(1, "Form ID is required"),
  }),
};

export const pageLogicSchema = {
  body: z.object({
    logic: z.array(
      z.object({
        whenPageKey: z.string().optional(),
        operator: z.enum(logicOperators).optional(),
        value: z.any().optional(),
        action: z.enum(logicActions).optional(),
        targetPageKey: z.string().optional(),
      })
    ),
  }),
  params: z.object({
    formId: z.string().min(1, "Form ID is required"),
    pageId: z.string().min(1, "Page ID is required"),
  }),
};

export const pageIdParamSchema = {
  params: z.object({
    formId: z.string().min(1, "Form ID is required"),
    pageId: z.string().min(1, "Page ID is required"),
  }),
};

export const deletePageLogicSchema = {
  params: z.object({
    formId: z.string().min(1, "Form ID is required"),
    pageId: z.string().min(1, "Page ID is required"),
  }),
};
