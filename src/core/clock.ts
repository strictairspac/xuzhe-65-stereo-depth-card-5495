/** 可注入的时钟，便于在测试里把“等待时间”变成确定性断言。 */
export type Clock = () => number
