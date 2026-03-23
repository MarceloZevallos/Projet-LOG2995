export interface BoardValidationCheck {
    key: string;
    label: string;
    isValid: boolean;
}

export interface BoardValidation {
    isValid: boolean;
    message: string;
    checks?: BoardValidationCheck[];
}
